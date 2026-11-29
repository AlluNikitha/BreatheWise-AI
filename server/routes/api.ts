import { Router } from 'express';
import type { Request, Response } from 'express';
import {
  getEnvironmentalSnapshot,
  locateByIp,
  reverseGeocode,
  searchLocations,
} from '../services/airQualityService.ts';
import {
  GeminiServiceError,
  generateChatReply,
  generateDailyPlan,
  generateIndoorGuidance,
  generateMobilityAdvice,
  generateOverviewRecommendations,
} from '../services/geminiService.ts';
import type {
  ChatLanguage,
  ChatMessage,
  EnvironmentalSnapshot,
  UserProfile,
} from '../../src/types/breathewise.ts';

export const apiRouter = Router();

function isValidCoord(lat: number, lon: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180
  );
}

function handleError(res: Response, err: unknown, fallbackMessage: string) {
  if (err instanceof GeminiServiceError) {
    return res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
    });
  }
  const message = err instanceof Error ? err.message : fallbackMessage;
  return res.status(502).json({
    error: message || fallbackMessage,
    code: 'UPSTREAM_ERROR',
  });
}

apiRouter.get('/health', (_req: Request, res: Response) => {
  const key = process.env.GEMINI_API_KEY?.trim();
  res.json({
    status: 'ok',
    aiConfigured: Boolean(key && key !== 'MY_GEMINI_API_KEY'),
    timestamp: new Date().toISOString(),
  });
});

apiRouter.get('/geocode', async (req: Request, res: Response) => {
  const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (query.length < 2 || query.length > 100) {
    return res.status(400).json({ error: 'Search query must be between 2 and 100 characters.' });
  }
  try {
    const results = await searchLocations(query);
    return res.json({ results });
  } catch (err) {
    return handleError(res, err, 'Failed to search locations.');
  }
});

apiRouter.get('/reverse-geocode', async (req: Request, res: Response) => {
  const lat = Number(req.query.lat);
  const lon = Number(req.query.lon);
  if (!isValidCoord(lat, lon)) {
    return res.status(400).json({ error: 'Valid latitude and longitude are required.' });
  }
  try {
    const location = await reverseGeocode(lat, lon);
    return res.json({ location });
  } catch (err) {
    return handleError(res, err, 'Failed to resolve coordinates.');
  }
});

apiRouter.get('/ip-locate', async (req: Request, res: Response) => {
  const forwarded = req.headers['x-forwarded-for'];
  const firstForwarded =
    typeof forwarded === 'string'
      ? forwarded.split(',')[0]?.trim()
      : Array.isArray(forwarded)
      ? forwarded[0]?.split(',')[0]?.trim()
      : undefined;
  const candidateIp = firstForwarded || req.socket.remoteAddress || undefined;

  try {
    const location = await locateByIp(candidateIp);
    return res.json({ location: location ?? null });
  } catch (err) {
    return handleError(res, err, 'Failed to resolve IP location.');
  }
});

apiRouter.get('/environment', async (req: Request, res: Response) => {
  const lat = Number(req.query.lat);
  const lon = Number(req.query.lon);
  const name = typeof req.query.name === 'string' ? req.query.name.slice(0, 120) : undefined;
  const country = typeof req.query.country === 'string' ? req.query.country.slice(0, 80) : undefined;
  const admin1 = typeof req.query.admin1 === 'string' ? req.query.admin1.slice(0, 80) : undefined;

  if (!isValidCoord(lat, lon)) {
    return res.status(400).json({ error: 'Valid latitude and longitude are required.' });
  }

  try {
    const snapshot = await getEnvironmentalSnapshot(lat, lon, name, country, admin1);
    return res.json(snapshot);
  } catch (err) {
    return handleError(res, err, 'Unable to fetch live Open-Meteo environmental data.');
  }
});

apiRouter.post('/ai/overview-tips', async (req: Request, res: Response) => {
  const body = req.body as { env?: EnvironmentalSnapshot; profile?: UserProfile };
  if (!body?.env?.location || !body?.profile) {
    return res.status(400).json({ error: 'Environmental context and user profile are required.' });
  }
  try {
    const recommendations = await generateOverviewRecommendations(body.env, body.profile);
    return res.json({ recommendations, generatedAt: new Date().toISOString() });
  } catch (err) {
    return handleError(res, err, 'Failed to generate AI recommendations.');
  }
});

apiRouter.post('/ai/daily-planner', async (req: Request, res: Response) => {
  const body = req.body as { env?: EnvironmentalSnapshot; profile?: UserProfile };
  if (!body?.env?.location || !body?.profile) {
    return res.status(400).json({ error: 'Environmental context and user profile are required.' });
  }
  try {
    const plan = await generateDailyPlan(body.env, body.profile);
    return res.json(plan);
  } catch (err) {
    return handleError(res, err, 'Failed to generate personalized daily plan.');
  }
});

apiRouter.post('/ai/indoor-guidance', async (req: Request, res: Response) => {
  const body = req.body as {
    env?: EnvironmentalSnapshot;
    profile?: UserProfile;
    roomSizeSqFt?: number;
  };
  const roomSize = Number(body?.roomSizeSqFt ?? 250);
  if (!body?.env?.location || !body?.profile || !Number.isFinite(roomSize) || roomSize < 30 || roomSize > 10000) {
    return res.status(400).json({ error: 'Valid environmental context, profile, and room size are required.' });
  }
  try {
    const guidance = await generateIndoorGuidance(body.env, body.profile, roomSize);
    return res.json(guidance);
  } catch (err) {
    return handleError(res, err, 'Failed to generate indoor air guidance.');
  }
});

apiRouter.post('/ai/mobility-advice', async (req: Request, res: Response) => {
  const body = req.body as {
    env?: EnvironmentalSnapshot;
    profile?: UserProfile;
    distanceKm?: number;
    tripPurpose?: string;
  };
  const distanceKm = Number(body?.distanceKm);
  if (!body?.env?.location || !body?.profile || !Number.isFinite(distanceKm) || distanceKm <= 0 || distanceKm > 500) {
    return res.status(400).json({ error: 'Valid trip distance (1–500 km), context, and profile are required.' });
  }
  const tripPurpose = typeof body.tripPurpose === 'string' ? body.tripPurpose.slice(0, 80) : 'Daily commute';
  try {
    const advice = await generateMobilityAdvice(body.env, body.profile, distanceKm, tripPurpose);
    return res.json(advice);
  } catch (err) {
    return handleError(res, err, 'Failed to generate mobility recommendation.');
  }
});

const VALID_LANGUAGES = new Set<ChatLanguage>(['en', 'te', 'hi', 'ml']);

apiRouter.post('/ai/chat', async (req: Request, res: Response) => {
  const body = req.body as {
    message?: string;
    history?: ChatMessage[];
    language?: ChatLanguage;
    deepThinking?: boolean;
    env?: EnvironmentalSnapshot;
    profile?: UserProfile;
  };

  const message = typeof body?.message === 'string' ? body.message.trim() : '';
  if (!message || message.length > 2000) {
    return res.status(400).json({ error: 'Message must be between 1 and 2000 characters.' });
  }
  if (!body?.env?.location || !body?.profile) {
    return res.status(400).json({ error: 'Environmental context and user profile are required.' });
  }
  const language: ChatLanguage = body.language && VALID_LANGUAGES.has(body.language) ? body.language : 'en';
  const history = Array.isArray(body.history) ? body.history : [];

  try {
    const reply = await generateChatReply({
      message,
      history,
      language,
      deepThinking: Boolean(body.deepThinking),
      env: body.env,
      profile: body.profile,
    });
    return res.json({
      reply,
      language,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return handleError(res, err, 'Failed to generate BreatheWise AI chat reply.');
  }
});
