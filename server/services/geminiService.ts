import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  ChatLanguage,
  ChatMessage,
  DailyPlanResult,
  EnvironmentalSnapshot,
  IndoorGuidanceResult,
  MobilityAdviceResult,
  OverviewRecommendation,
  UserProfile,
} from '../../src/types/breathewise.ts';

export class GeminiServiceError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string, statusCode = 500, code = 'GEMINI_ERROR') {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new GeminiServiceError(
      'Gemini API key is not configured yet. Please configure GEMINI_API_KEY in Settings > Secrets.',
      503,
      'GEMINI_MISSING_KEY'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isTransientHighDemandError(err: unknown): boolean {
  const message = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    message.includes('503') ||
    message.includes('unavailable') ||
    message.includes('high demand') ||
    message.includes('overloaded') ||
    message.includes('try again later')
  );
}

function isQuotaOrRateLimitError(err: unknown): boolean {
  const message = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return message.includes('resource_exhausted') || message.includes('429') || message.includes('quota');
}

function shouldFallbackToLite(err: unknown): boolean {
  return isTransientHighDemandError(err) || isQuotaOrRateLimitError(err);
}

async function generateWithFallback(
  ai: GoogleGenAI,
  primaryModel: string,
  contents: string,
  config: Record<string, unknown>
) {
  const fallbackConfig = { ...config };
  delete fallbackConfig.thinkingConfig;

  const attempts: Array<{ model: string; cfg: Record<string, unknown>; delayMs: number }> = [
    { model: primaryModel, cfg: config, delayMs: 0 },
    { model: 'gemini-3.1-flash-lite', cfg: fallbackConfig, delayMs: 250 },
    { model: 'gemini-3.1-flash-lite', cfg: fallbackConfig, delayMs: 900 },
  ];

  let lastErr: unknown;
  for (const attempt of attempts) {
    if (attempt.delayMs > 0) {
      await new Promise((r) => setTimeout(r, attempt.delayMs));
    }
    try {
      return await ai.models.generateContent({
        model: attempt.model,
        contents,
        config: attempt.cfg,
      });
    } catch (err) {
      lastErr = err;
      if (!shouldFallbackToLite(err)) {
        throw err;
      }
    }
  }
  throw lastErr;
}

function mapGeminiError(err: unknown): GeminiServiceError {
  if (err instanceof GeminiServiceError) {
    return err;
  }
  const message = err instanceof Error ? err.message : String(err);
  const lower = message.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return new GeminiServiceError(
      'Gemini API authentication failed. Please verify your API key in Settings > Secrets.',
      403,
      'GEMINI_AUTH_ERROR'
    );
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return new GeminiServiceError(
      'Gemini API rate or quota limit reached. Please wait a moment and try again.',
      429,
      'GEMINI_QUOTA_EXCEEDED'
    );
  }
  if (isTransientHighDemandError(err)) {
    return new GeminiServiceError(
      'Gemini AI is temporarily experiencing high demand. Please retry in a few seconds.',
      503,
      'GEMINI_HIGH_DEMAND'
    );
  }
  return new GeminiServiceError(
    `AI service temporarily unavailable: ${message}`,
    502,
    'GEMINI_UPSTREAM_ERROR'
  );
}

function describeWeatherCodeServer(code: number | null): string {
  if (code === null) return 'Unavailable';
  if (code === 0) return 'Clear sky';
  if (code <= 3) return 'Partly cloudy';
  if (code === 45 || code === 48) return 'Fog or winter haze';
  if (code >= 51 && code <= 57) return 'Light drizzle';
  if (code >= 61 && code <= 67) return 'Rain showers';
  if (code >= 71 && code <= 77) return 'Snowfall';
  if (code >= 80 && code <= 82) return 'Rain showers';
  if (code >= 95) return 'Thunderstorm';
  return 'Overcast';
}

function formatEnvContext(env: EnvironmentalSnapshot): string {
  const c = env.current;
  const next24h = env.hourly.filter((h) => h.isForecast).slice(0, 24);
  const next12h = next24h.slice(0, 12);

  const forecastPeakAqi = next12h.reduce<number | null>(
    (max, pt) => (typeof pt.usAqi === 'number' && (max === null || pt.usAqi > max) ? pt.usAqi : max),
    null
  );
  const forecastMinAqi = next12h.reduce<number | null>(
    (min, pt) => (typeof pt.usAqi === 'number' && (min === null || pt.usAqi < min) ? pt.usAqi : min),
    null
  );

  const peakRain24h = next24h.reduce<number | null>(
    (max, pt) => (typeof pt.precipProb === 'number' && (max === null || pt.precipProb > max) ? pt.precipProb : max),
    null
  );
  const rainyHours = next24h
    .filter((pt) => typeof pt.precipProb === 'number' && pt.precipProb >= 30)
    .slice(0, 6)
    .map((pt) => `${pt.label} (${pt.precipProb}%)`);

  const todayIsoDate = (env.current.time ?? new Date().toISOString()).slice(0, 10);
  const todayIdx = env.daily.findIndex((d) => d.date === todayIsoDate);
  const todaySummary = todayIdx >= 0 ? env.daily[todayIdx] : env.daily[0];
  const upcomingSlice = todayIdx >= 0 ? env.daily.slice(todayIdx, todayIdx + 4) : env.daily.slice(0, 4);
  const dailyOutlooks = upcomingSlice.map(
    (d) =>
      `${d.label}: Temp ${d.tempMin ?? 'N/A'}–${d.tempMax ?? 'N/A'}°C, Rain chance max ${d.precipProbMax ?? 'N/A'}%, Wind max ${d.windSpeedMax ?? 'N/A'} km/h, UV max ${d.uvIndexMax ?? 'N/A'}, AQI avg/peak ${d.aqiAvg ?? 'N/A'}/${d.aqiMax ?? 'N/A'}`
  );

  return [
    `Location: ${env.location.name}${env.location.admin1 ? `, ${env.location.admin1}` : ''}${env.location.country ? `, ${env.location.country}` : ''} (${env.location.latitude.toFixed(3)}, ${env.location.longitude.toFixed(3)})`,
    `Data Mode: ${env.isDemo ? 'DEMO SAMPLE DATA (winter smog scenario)' : 'Live Open-Meteo Copernicus CAMS Atmospheric & Weather Forecast'}`,
    `Current Weather: ${describeWeatherCodeServer(c.weatherCode)} | Temp: ${c.temperature !== null ? `${c.temperature}°C` : 'Unavailable'} (Feels like ${c.apparentTemperature !== null ? `${c.apparentTemperature}°C` : 'Unavailable'}) | Humidity: ${c.humidity !== null ? `${c.humidity}%` : 'Unavailable'} | Wind: ${c.windSpeed !== null ? `${c.windSpeed} km/h` : 'Unavailable'} | UV Index: ${c.uvIndex ?? 'Unavailable'}`,
    `Current US AQI: ${c.usAqi ?? 'Unavailable'} | PM2.5: ${c.pm25 !== null ? `${c.pm25} µg/m³` : 'Unavailable'} | PM10: ${c.pm10 !== null ? `${c.pm10} µg/m³` : 'Unavailable'} | NO2: ${c.no2 !== null ? `${c.no2} µg/m³` : 'Unavailable'} | O3: ${c.ozone !== null ? `${c.ozone} µg/m³` : 'Unavailable'}`,
    `Next 12h Forecast US AQI Range: ${forecastMinAqi !== null && forecastPeakAqi !== null ? `${forecastMinAqi} to ${forecastPeakAqi}` : 'Unavailable'}`,
    `Next 24h Rain Probability Peak: ${peakRain24h !== null ? `${peakRain24h}%` : 'Unavailable'}${rainyHours.length > 0 ? ` | Notable rain windows: ${rainyHours.join(', ')}` : ' | No hourly rain windows >= 30%'}`,
    todaySummary
      ? `Today Outlook (${todaySummary.label}): Low/High ${todaySummary.tempMin ?? 'N/A'}°C / ${todaySummary.tempMax ?? 'N/A'}°C, Max Rain Prob ${todaySummary.precipProbMax ?? 'N/A'}%, Max Wind ${todaySummary.windSpeedMax ?? 'N/A'} km/h, Max UV ${todaySummary.uvIndexMax ?? 'N/A'}`
      : 'Today Outlook: Unavailable',
    dailyOutlooks.length > 0 ? `Multi-Day Forecast:\n  - ${dailyOutlooks.join('\n  - ')}` : '',
    `Timestamp: ${env.fetchedAt}`,
  ]
    .filter(Boolean)
    .join('\n');
}

function formatProfileContext(profile: UserProfile): string {
  return [
    `Name: ${profile.name || 'Resident'}`,
    `Age Group: ${profile.ageGroup}`,
    `Occupation: ${profile.occupation || 'Not specified'}`,
    `Daily Commute: ${profile.commuteType}`,
    `Exercise Routine: ${profile.exerciseRoutine || 'General daily movement'}`,
    `Household Members: ${profile.householdChildren} children, ${profile.householdAdults} adults, ${profile.householdElderly} elderly`,
    `Respiratory Sensitivity: ${profile.hasRespiratorySensitivity ? `Yes (${profile.respiratoryNotes || 'User indicated respiratory sensitivity'})` : 'None reported'}`,
    `Home Type: ${profile.homeType}`,
    `Air Purifier Availability: ${profile.purifierAvailability}`,
    `Budget Tier: ${profile.budget}`,
  ].join('\n');
}

function safeParseJson<T>(rawText: string | undefined, label: string): T {
  const cleaned = (rawText ?? '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  if (!cleaned) {
    throw new GeminiServiceError(
      `AI returned an empty ${label} payload. Please retry.`,
      502,
      'GEMINI_EMPTY_RESPONSE'
    );
  }
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    throw new GeminiServiceError(
      `AI returned an invalid structured ${label} response. Please retry.`,
      502,
      'GEMINI_INVALID_JSON'
    );
  }
}

function asNonEmptyString(val: unknown, fallback: string): string {
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : fallback;
}

function asStringArray(val: unknown, fallback: string[]): string[] {
  if (!Array.isArray(val)) return fallback;
  const cleaned = val
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map((item) => item.trim());
  return cleaned.length > 0 ? cleaned : fallback;
}

export async function generateOverviewRecommendations(
  env: EnvironmentalSnapshot,
  profile: UserProfile
): Promise<OverviewRecommendation[]> {
  try {
    const ai = getClient();
    const prompt = `You are BreatheWise AI, an urban air quality and sustainable living advisor.
Based strictly on the environmental context and household profile below, return exactly 3 concise, high-impact recommendations for today.
Strict accuracy rules:
- Reference ONLY actual AQI, PM2.5, weather, and household details from the context. Never invent numbers.
- Never claim to prevent disease or guarantee health outcomes; frame benefits as reducing pollutant exposure or emissions.
- For each recommendation, provide all 5 impact parts: action (detail), why (reason), householdBenefit, environmentalBenefit, and limitation.

ENVIRONMENTAL DATA:
${formatEnvContext(env)}

HOUSEHOLD PROFILE:
${formatProfileContext(profile)}`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.1-flash-lite',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING, description: 'Short actionable headline under 8 words.' },
              category: {
                type: Type.STRING,
                description: 'One of: outdoor, indoor, mobility, health',
              },
              detail: { type: Type.STRING, description: 'Specific practical action in 1-2 sentences.' },
              reason: {
                type: Type.STRING,
                description: 'Why this matters right now citing actual AQI/PM2.5/weather.',
              },
              householdBenefit: {
                type: Type.STRING,
                description: 'Expected household exposure-reduction or comfort benefit.',
              },
              environmentalBenefit: {
                type: Type.STRING,
                description: 'Expected emissions or energy benefit, or "Indoor exposure focus (no direct tailpipe change)" if indoor-only.',
              },
              limitation: {
                type: Type.STRING,
                description: 'Key limitation or uncertainty (e.g., gridded model estimate vs street-level sensors, cannot guarantee health outcomes).',
              },
            },
            required: [
              'title',
              'category',
              'detail',
              'reason',
              'householdBenefit',
              'environmentalBenefit',
              'limitation',
            ],
          },
        },
      },
    });

    const parsed = safeParseJson<Array<Record<string, unknown>>>(
      response.text,
      'overview recommendations'
    );
    if (!Array.isArray(parsed) || parsed.length === 0) {
      throw new GeminiServiceError(
        'AI could not produce valid overview recommendations. Please try refreshing.',
        502,
        'GEMINI_INVALID_SCHEMA'
      );
    }

    const validCategories = new Set(['outdoor', 'indoor', 'mobility', 'health']);
    return parsed.slice(0, 3).map((item) => {
      const catRaw = typeof item.category === 'string' ? item.category.trim().toLowerCase() : 'health';
      return {
        title: asNonEmptyString(item.title, 'Adjust Today’s Air Exposure'),
        category: (validCategories.has(catRaw) ? catRaw : 'health') as OverviewRecommendation['category'],
        detail: asNonEmptyString(item.detail, 'Check hourly AQI trends before scheduling outdoor tasks.'),
        reason: asNonEmptyString(item.reason, 'Based on current atmospheric readings and household profile.'),
        householdBenefit: asNonEmptyString(
          item.householdBenefit,
          'Helps reduce cumulative household inhalation of elevated particulates.'
        ),
        environmentalBenefit: asNonEmptyString(
          item.environmentalBenefit,
          'Supports lower-emission daily energy and travel choices.'
        ),
        limitation: asNonEmptyString(
          item.limitation,
          'Model-based gridded AQI estimate (~11–40 km); cannot prevent illness or replace clinical advice.'
        ),
      };
    });
  } catch (err) {
    throw mapGeminiError(err);
  }
}

export async function generateDailyPlan(
  env: EnvironmentalSnapshot,
  profile: UserProfile
): Promise<DailyPlanResult> {
  try {
    const ai = getClient();
    const hourlyWindowSummary = env.hourly
      .slice(0, 36)
      .map(
        (h) =>
          `${h.label} (${h.isForecast ? 'Forecast' : 'Observed'}): AQI=${h.usAqi ?? 'N/A'}, PM2.5=${h.pm25 ?? 'N/A'}, Temp=${h.temperature ?? 'N/A'}°C, Wind=${h.windSpeed ?? 'N/A'}km/h`
      )
      .join('\n');

    const prompt = `You are BreatheWise AI, a senior environmental health & sustainable daily routine planner.
Analyze the user's household profile, actual current air quality, weather, and hourly forecast to build a deeply reasoned Morning, Afternoon, and Evening routine for today.
Strict Rules:
1. Ground every recommendation in the provided numbers and the user's exact occupation, commuteType (${profile.commuteType}), exerciseRoutine (${profile.exerciseRoutine}), ageGroup (${profile.ageGroup}), household members (children: ${profile.householdChildren}, adults: ${profile.householdAdults}, elderly: ${profile.householdElderly}), respiratory sensitivity, purifierAvailability (${profile.purifierAvailability}), and budget (${profile.budget}).
2. Tailor sharply to the user: e.g., a school-going child in a family needs school-commute timing, recess/play precautions, and family purifier/sleep-room planning; a motorcycle/two-wheeler commuter needs direct tailpipe & N95 protection, alternative transit/carpool swaps, and visibility/wind guidance.
3. Explain WHY each suggestion fits pollutant & weather dynamics (e.g., morning temperature inversion trapping PM2.5, afternoon wind dispersion, rush-hour NO2).
4. Include explicit Household Benefit, Environmental Benefit (with low-emission alternative), and Limitations/Uncertainty for each period. Never claim disease prevention or guaranteed medical outcomes.
5. Return exactly 3 routine blocks: Morning, Afternoon, Evening.

ENVIRONMENTAL CONTEXT:
${formatEnvContext(env)}

HOURLY TREND & FORECAST SAMPLE:
${hourlyWindowSummary}

USER PROFILE:
${formatProfileContext(profile)}`;

    const response = await generateWithFallback(ai, 'gemini-4-hydrogen', prompt, {
        thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
        systemInstruction:
          'Return structured JSON strictly matching the schema. Keep actions specific to the user profile, practical, and scientifically honest.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: {
              type: Type.STRING,
              description: '2-sentence executive overview of today air conditions and main strategy.',
            },
            keyDataPointsUsed: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'List of 3-5 exact data points referenced (e.g. US AQI 184, Wind 4.8 km/h).',
            },
            routines: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  period: { type: Type.STRING, description: 'Morning, Afternoon, or Evening' },
                  timeWindow: { type: Type.STRING, description: 'e.g. 6:30 AM – 11:30 AM' },
                  headline: { type: Type.STRING, description: 'Short strategic title for this block' },
                  precautionLevel: {
                    type: Type.STRING,
                    description: 'One of: Low Risk, Moderate Caution, High Precaution, Stay Indoors',
                  },
                  actions: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                    description: '3 to 4 concrete actions tailored to user commute, exercise, and home.',
                  },
                  whyRecommended: {
                    type: Type.STRING,
                    description: 'Clear explanation of WHY these actions fit today pollutant & weather dynamics.',
                  },
                  householdNote: {
                    type: Type.STRING,
                    description: 'Tailored guidance for children, elderly, or respiratory-sensitive members.',
                  },
                  householdBenefit: {
                    type: Type.STRING,
                    description: 'Expected exposure-reduction or indoor air benefit without claiming disease prevention.',
                  },
                  environmentalBenefit: {
                    type: Type.STRING,
                    description: 'Expected emissions/energy benefit from low-emission swaps or trip consolidation.',
                  },
                  limitationNote: {
                    type: Type.STRING,
                    description: 'Honest limitation or uncertainty (e.g., street-level traffic variation, rough CO2 averages).',
                  },
                },
                required: [
                  'period',
                  'timeWindow',
                  'headline',
                  'precautionLevel',
                  'actions',
                  'whyRecommended',
                  'householdNote',
                  'householdBenefit',
                  'environmentalBenefit',
                  'limitationNote',
                ],
              },
            },
          },
          required: ['summary', 'keyDataPointsUsed', 'routines'],
        },
    });

    const parsed = safeParseJson<Record<string, unknown>>(response.text, 'daily plan');
    const rawRoutines = Array.isArray(parsed.routines) ? parsed.routines : [];
    if (rawRoutines.length === 0) {
      throw new GeminiServiceError(
        'AI could not structure Morning, Afternoon, and Evening routines. Please try regenerating.',
        502,
        'GEMINI_INVALID_SCHEMA'
      );
    }

    const validPeriods = new Set(['Morning', 'Afternoon', 'Evening']);
    const validLevels = new Set(['Low Risk', 'Moderate Caution', 'High Precaution', 'Stay Indoors']);
    const fallbackPeriods: Array<'Morning' | 'Afternoon' | 'Evening'> = ['Morning', 'Afternoon', 'Evening'];

    const validatedRoutines = rawRoutines.slice(0, 3).map((raw, idx) => {
      const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
      const periodStr = typeof r.period === 'string' && validPeriods.has(r.period)
        ? (r.period as 'Morning' | 'Afternoon' | 'Evening')
        : fallbackPeriods[idx];
      const levelStr = typeof r.precautionLevel === 'string' && validLevels.has(r.precautionLevel)
        ? (r.precautionLevel as DailyPlanResult['routines'][number]['precautionLevel'])
        : 'Moderate Caution';

      return {
        period: periodStr,
        timeWindow: asNonEmptyString(r.timeWindow, idx === 0 ? '6:30 AM – 11:30 AM' : idx === 1 ? '12:00 PM – 4:30 PM' : '5:00 PM – 10:00 PM'),
        headline: asNonEmptyString(r.headline, `${periodStr} Exposure & Low-Emission Routine`),
        precautionLevel: levelStr,
        actions: asStringArray(r.actions, ['Review local hourly AQI before heading outdoors.']),
        whyRecommended: asNonEmptyString(r.whyRecommended, 'Aligned with hourly atmospheric dispersion and pollutant profile.'),
        householdNote: asNonEmptyString(r.householdNote, 'Monitor comfort for children, seniors, and sensitive family members.'),
        householdBenefit: asNonEmptyString(r.householdBenefit, 'Helps lower peak particulate inhalation during higher-pollution hours.'),
        environmentalBenefit: asNonEmptyString(r.environmentalBenefit, 'Prioritizes lower-emission transit and trip consolidation where feasible.'),
        limitationNote: asNonEmptyString(r.limitationNote, 'Forecasts are gridded model estimates and cannot replace clinical guidance or guarantee health outcomes.'),
      };
    });

    return {
      generatedAt: new Date().toISOString(),
      summary: asNonEmptyString(parsed.summary, 'Personalized routine generated from current atmospheric data.'),
      keyDataPointsUsed: asStringArray(parsed.keyDataPointsUsed, [`Location: ${env.location.name}`]),
      routines: validatedRoutines,
    };
  } catch (err) {
    throw mapGeminiError(err);
  }
}

export async function generateIndoorGuidance(
  env: EnvironmentalSnapshot,
  profile: UserProfile,
  roomSizeSqFt: number
): Promise<IndoorGuidanceResult> {
  try {
    const ai = getClient();
    const prompt = `You are BreatheWise AI, an indoor air quality specialist.
Provide practical indoor air safety guidance for this user's home (${profile.homeType}, primary room ~${roomSizeSqFt} sq ft, purifier status: ${profile.purifierAvailability}, budget: ${profile.budget}, children: ${profile.householdChildren}, elderly: ${profile.householdElderly}, respiratory sensitivity: ${profile.hasRespiratorySensitivity}) given current outdoor air quality.
Crucial scientific rules:
- Explain clearly that indoor houseplants do NOT meaningfully filter PM2.5 or replace mechanical HEPA/MERV filtration at room scale.
- Provide expected household benefit, environmental/energy benefit, and honest limitations (e.g., HEPA captures particulates but not gaseous NO2/CO unless equipped with heavy activated carbon; DIY fans help PM2.5 without filtering gases).
- Never claim disease prevention.

ENVIRONMENTAL CONTEXT:
${formatEnvContext(env)}

HOUSEHOLD PROFILE:
${formatProfileContext(profile)}`;

    const response = await generateWithFallback(ai, 'gemini-4-hydrogen', prompt, {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            ventilationWindow: {
              type: Type.STRING,
              description: 'Best time window today to ventilate or keep sealed based on hourly data.',
            },
            ventilationVerdict: {
              type: Type.STRING,
              description: 'One of: Open Windows, Brief Cross-Ventilation, Keep Sealed & Filter',
            },
            purifierPlan: {
              type: Type.STRING,
              description: 'HEPA CADR guidance tailored to their room size and purifier availability.',
            },
            cookingAndSmokeTips: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '3 specific actions for cooking exhaust, dust, and indoor smoke.',
            },
            budgetAlternatives: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '3 budget-conscious ways to cut indoor PM2.5 (e.g. DIY MERV-13 fan, draft sealing).',
            },
            plantLimitationNote: {
              type: Type.STRING,
              description: 'Clear 1-2 sentence scientific note on why houseplants are not a filtration substitute.',
            },
            householdBenefit: {
              type: Type.STRING,
              description: 'Expected reduction in indoor PM2.5/smoke exposure for this household.',
            },
            environmentalBenefit: {
              type: Type.STRING,
              description: 'Energy/filter-longevity benefit (e.g., sealing drafts cuts HVAC/purifier power draw).',
            },
            limitationNote: {
              type: Type.STRING,
              description: 'Limitations: mechanical filters do not remove CO/NO2 without carbon media; cannot prevent illness.',
            },
          },
          required: [
            'ventilationWindow',
            'ventilationVerdict',
            'purifierPlan',
            'cookingAndSmokeTips',
            'budgetAlternatives',
            'plantLimitationNote',
            'householdBenefit',
            'environmentalBenefit',
            'limitationNote',
          ],
        },
    });

    const parsed = safeParseJson<Record<string, unknown>>(response.text, 'indoor guidance');
    const validVerdicts = new Set(['Open Windows', 'Brief Cross-Ventilation', 'Keep Sealed & Filter']);
    const verdictRaw = typeof parsed.ventilationVerdict === 'string' ? parsed.ventilationVerdict : '';
    const ventilationVerdict: IndoorGuidanceResult['ventilationVerdict'] = validVerdicts.has(verdictRaw)
      ? (verdictRaw as IndoorGuidanceResult['ventilationVerdict'])
      : (env.current.usAqi ?? 101) <= 50
      ? 'Open Windows'
      : (env.current.usAqi ?? 101) <= 100
      ? 'Brief Cross-Ventilation'
      : 'Keep Sealed & Filter';

    return {
      generatedAt: new Date().toISOString(),
      ventilationWindow: asNonEmptyString(
        parsed.ventilationWindow,
        'Monitor hourly outdoor AQI and ventilate briefly only during the lowest-pollution midday window.'
      ),
      ventilationVerdict,
      purifierPlan: asNonEmptyString(
        parsed.purifierPlan,
        `Size mechanical True HEPA or MERV-13 filtration for your ${roomSizeSqFt} sq ft room and prioritize bedrooms overnight.`
      ),
      cookingAndSmokeTips: asStringArray(parsed.cookingAndSmokeTips, [
        'Run a vented kitchen exhaust fan during cooking and 15 minutes after.',
        'Avoid incense, candles, and mosquito coils while windows remain closed.',
        'Damp-mop floors instead of dry sweeping to keep settled dust out of the air.',
      ]),
      budgetAlternatives: asStringArray(parsed.budgetAlternatives, [
        'Seal door and window gaps with weatherstripping or damp towels during smog peaks.',
        'Pair a standard box fan with a MERV-13 pleated filter for low-cost PM2.5 capture.',
        'Consolidate filtration in one shared bedroom overnight rather than the whole home.',
      ]),
      plantLimitationNote: asNonEmptyString(
        parsed.plantLimitationNote,
        'Indoor houseplants do not meaningfully remove PM2.5 or winter smog at room scale and cannot replace mechanical HEPA or MERV-13 filtration.'
      ),
      householdBenefit: asNonEmptyString(
        parsed.householdBenefit,
        'Helps lower indoor fine particulate buildup in sleeping and cooking areas.'
      ),
      environmentalBenefit: asNonEmptyString(
        parsed.environmentalBenefit,
        'Sealing drafts and targeted room filtration reduces unnecessary energy consumption.'
      ),
      limitationNote: asNonEmptyString(
        parsed.limitationNote,
        'Standard HEPA/MERV filters capture particles but do not filter gaseous pollutants like NO2 or CO without activated carbon, and do not guarantee health outcomes.'
      ),
    };
  } catch (err) {
    throw mapGeminiError(err);
  }
}

export async function generateMobilityAdvice(
  env: EnvironmentalSnapshot,
  profile: UserProfile,
  distanceKm: number,
  tripPurpose: string
): Promise<MobilityAdviceResult> {
  try {
    const ai = getClient();
    const prompt = `You are BreatheWise AI, a sustainable urban mobility and health exposure advisor.
Compare the user's CURRENT commute mode (${profile.commuteType}) against Public Transport, Carpool, Trip Consolidation, Cycling, and Walking for a ${distanceKm} km "${tripPurpose}" trip right now.
Strict rules:
- Explicitly contrast their current commute (${profile.commuteType}) with practical lower-emission and safer alternatives.
- Avoid recommending outdoor cycling or walking when US AQI > 100 (especially > 150 Unhealthy) or during hazardous weather.
- Never claim exact emission reductions without stating they are approximate fleet-average estimates.
- Provide expected household benefit, environmental benefit, and limitations/uncertainty.

ENVIRONMENTAL CONTEXT:
${formatEnvContext(env)}

USER PROFILE:
${formatProfileContext(profile)}`;

    const response = await generateWithFallback(ai, 'gemini-4-hydrogen', prompt, {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            recommendedMode: { type: Type.STRING },
            runnerUpMode: { type: Type.STRING },
            currentModeComparison: {
              type: Type.STRING,
              description: 'Direct comparison vs user current commute mode on approximate CO2 and exposure.',
            },
            exposureWarning: {
              type: Type.STRING,
              description: 'Honest safety note on outdoor breathing exposure during walking, cycling, or two-wheeler trips.',
            },
            reasoning: {
              type: Type.STRING,
              description: '2-3 sentences balancing approximate emissions, distance, trip consolidation, and air quality safety.',
            },
            weatherImpact: {
              type: Type.STRING,
              description: 'How current wind, rain chance, humidity, and temperature affect this commute.',
            },
            householdBenefit: {
              type: Type.STRING,
              description: 'Expected inhalation exposure reduction or travel-comfort benefit.',
            },
            environmentalBenefit: {
              type: Type.STRING,
              description: 'Approximate emissions savings with transparent assumption caveat.',
            },
            limitationNote: {
              type: Type.STRING,
              description: 'Uncertainty note (real route emissions depend on vehicle occupancy, fuel mix, and traffic congestion).',
            },
          },
          required: [
            'recommendedMode',
            'runnerUpMode',
            'currentModeComparison',
            'exposureWarning',
            'reasoning',
            'weatherImpact',
            'householdBenefit',
            'environmentalBenefit',
            'limitationNote',
          ],
        },
    });

    const parsed = safeParseJson<Record<string, unknown>>(response.text, 'mobility advice');
    return {
      generatedAt: new Date().toISOString(),
      recommendedMode: asNonEmptyString(parsed.recommendedMode, 'Public Bus / Metro'),
      runnerUpMode: asNonEmptyString(parsed.runnerUpMode, 'Carpool (2–3 Riders)'),
      currentModeComparison: asNonEmptyString(
        parsed.currentModeComparison,
        `Compared to your saved commute (${profile.commuteType.replace('_', ' ')}), enclosed transit or shared rides can reduce per-passenger emissions and roadside inhalation.`
      ),
      exposureWarning: asNonEmptyString(
        parsed.exposureWarning,
        'Avoid strenuous outdoor cycling or walking along busy corridors when US AQI exceeds 100–150.'
      ),
      reasoning: asNonEmptyString(
        parsed.reasoning,
        'Balances approximate tailpipe CO2 per passenger-km against ambient particulate inhalation risk.'
      ),
      weatherImpact: asNonEmptyString(
        parsed.weatherImpact,
        'Account for local wind speed, temperature, and rain probability before selecting exposed travel.'
      ),
      householdBenefit: asNonEmptyString(
        parsed.householdBenefit,
        'Reduces direct exposure to roadside PM2.5 and vehicle exhaust compared to open two-wheelers or heavy exertion outdoors.'
      ),
      environmentalBenefit: asNonEmptyString(
        parsed.environmentalBenefit,
        'Estimated tailpipe CO2e reduction based on average passenger-km factors; combining errands into one trip multiplies savings.'
      ),
      limitationNote: asNonEmptyString(
        parsed.limitationNote,
        'Emissions are approximate fleet averages, not measured tailpipe telemetry, and depend on transit load factors and traffic.'
      ),
    };
  } catch (err) {
    throw mapGeminiError(err);
  }
}

const LANGUAGE_LABELS: Record<ChatLanguage, string> = {
  en: 'English',
  te: 'Telugu (తెలుగు)',
  hi: 'Hindi (हिन्दी)',
  ml: 'Malayalam (മലയാളം)',
};

export async function generateChatReply(params: {
  message: string;
  history: ChatMessage[];
  language: ChatLanguage;
  deepThinking: boolean;
  env: EnvironmentalSnapshot;
  profile: UserProfile;
}): Promise<string> {
  try {
    const ai = getClient();
    const targetLanguage = LANGUAGE_LABELS[params.language] ?? 'English';

    const systemInstruction = `You are BreatheWise AI, a warm, scientifically accurate Urban Air Quality, Weather Decision, and Sustainable Living Assistant.
Respond exclusively in ${targetLanguage}. If the user asks in Telugu, Hindi, or Malayalam (or selects that language), write natural, clear, everyday ${targetLanguage} prose (you may keep standard pollutant codes like PM2.5, AQI, NO2, O3, UV, HEPA recognizable).

CAPABILITIES & GUIDANCE:
- Weather & Rain Prediction: Answer questions like "Will it rain today?", "Should I carry an umbrella?", or "Best time to go out?" using the hourly rain probability, temperature min/max, wind speed, UV index, and multi-day forecast in LIVE CONTEXT. Help the user decide what outdoor plans are safe or should be rescheduled.
- All-Age Safety Measures: Whenever asked for a weather/air report, outdoor decision, or family guidance, include clear, practical safety measures organized by age group:
  * Children & Teens (school/recess, outdoor play, hydration/rain gear)
  * Adults & Commuters (work travel, exercise timing, N95/umbrella prep)
  * Seniors (60+) & Sensitive Groups (respiratory/temperature/slip precautions)

STRICT GROUNDING RULES:
1. Only cite air quality, rain probability, and weather values present in the LIVE CONTEXT below. Never invent readings, station numbers, or forecasts. If a metric is "Unavailable", say so plainly.
2. Never make clinical diagnoses or prescribe medications. Offer practical environmental health precautions and advise consulting a clinician for persistent symptoms.
3. Keep answers concise, structured, and immediately actionable (use short headings or bullet points).
4. Tailor advice to the user's household members (children, elderly, respiratory sensitivity), commute, and home setup.

LIVE ENVIRONMENTAL CONTEXT:
${formatEnvContext(params.env)}

USER HOUSEHOLD PROFILE:
${formatProfileContext(params.profile)}`;

    const rawFiltered = params.history
      .filter((m) => m && typeof m.content === 'string' && m.content.trim().length > 0)
      .slice(-10);

    // Ensure clean alternating user/model turns even if prior failed messages existed in localStorage
    const formattedHistory: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];
    for (const m of rawFiltered) {
      const role: 'user' | 'model' = m.role === 'user' ? 'user' : 'model';
      const text = m.content.trim();
      const prev = formattedHistory[formattedHistory.length - 1];
      if (prev && prev.role === role) {
        prev.parts[0].text = `${prev.parts[0].text}\n\n${text}`;
      } else {
        formattedHistory.push({ role, parts: [{ text }] });
      }
    }
    if (formattedHistory.length > 0 && formattedHistory[0].role === 'model') {
      formattedHistory.shift();
    }

    let response;
    const chatAttempts = [
      {
        model: 'gemini-4-hydrogen',
        delayMs: 0,
        config: {
          systemInstruction,
          thinkingConfig: {
            thinkingLevel: params.deepThinking ? ThinkingLevel.HIGH : ThinkingLevel.MEDIUM,
          },
        },
      },
      { model: 'gemini-3.1-flash-lite', delayMs: 250, config: { systemInstruction } },
      { model: 'gemini-3.1-flash-lite', delayMs: 900, config: { systemInstruction } },
    ];

    let lastChatErr: unknown;
    for (const attempt of chatAttempts) {
      if (attempt.delayMs > 0) {
        await new Promise((r) => setTimeout(r, attempt.delayMs));
      }
      try {
        const chat = ai.chats.create({
          model: attempt.model,
          history: formattedHistory,
          config: attempt.config,
        });
        response = await chat.sendMessage({ message: params.message });
        break;
      } catch (err) {
        lastChatErr = err;
        if (!shouldFallbackToLite(err)) {
          throw err;
        }
      }
    }
    if (!response) {
      throw lastChatErr;
    }

    const reply = response.text?.trim();
    if (!reply) {
      throw new GeminiServiceError('Gemini returned an empty response.', 502, 'GEMINI_EMPTY_RESPONSE');
    }
    return reply;
  } catch (err) {
    throw mapGeminiError(err);
  }
}
