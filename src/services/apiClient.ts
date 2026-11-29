import type {
  ChatLanguage,
  ChatMessage,
  DailyPlanResult,
  EnvironmentalSnapshot,
  IndoorGuidanceResult,
  LocationInfo,
  MobilityAdviceResult,
  OverviewRecommendation,
  UserProfile,
} from '../types/breathewise';

async function apiRequest<T>(
  url: string,
  options?: RequestInit,
  timeoutMs = 35000
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      headers: {
        'Content-Type': 'application/json',
      },
      signal: options?.signal ?? AbortSignal.timeout(timeoutMs),
      ...options,
    });
  } catch (err) {
    if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
      throw new Error('Request timed out while contacting BreatheWise server. Please retry or use Demo Mode.');
    }
    throw new Error('Network error while reaching BreatheWise server. Please check your connection.');
  }

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg =
      typeof (payload as { error?: string }).error === 'string'
        ? (payload as { error: string }).error
        : `Request failed with status ${res.status}`;
    throw new Error(errMsg);
  }
  return payload as T;
}

export async function searchLocationsApi(query: string): Promise<LocationInfo[]> {
  const data = await apiRequest<{ results: LocationInfo[] }>(
    `/api/geocode?q=${encodeURIComponent(query)}`
  );
  return data.results;
}

export async function reverseGeocodeApi(lat: number, lon: number): Promise<LocationInfo> {
  const data = await apiRequest<{ location: LocationInfo }>(
    `/api/reverse-geocode?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`
  );
  return data.location;
}

export async function ipLocateApi(): Promise<LocationInfo> {
  try {
    const data = await apiRequest<{ location: LocationInfo }>('/api/ip-locate');
    if (data.location && Number.isFinite(data.location.latitude)) {
      return data.location;
    }
  } catch {
    // Fall back to direct browser IP lookup (handles localhost or proxy without forwarded headers)
  }

  try {
    const res = await fetch('https://get.geojs.io/v1/ip/geo.json', {
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) {
      const geo = (await res.json()) as {
        city?: string;
        region?: string;
        country?: string;
        latitude?: string | number;
        longitude?: string | number;
        timezone?: string;
      };
      const lat = Number(geo.latitude);
      const lon = Number(geo.longitude);
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        return {
          name: geo.city || geo.region || geo.country || 'Detected Location',
          admin1: geo.region,
          country: geo.country,
          latitude: lat,
          longitude: lon,
          timezone: geo.timezone,
        };
      }
    }
  } catch {
    // Try secondary browser IP lookup
  }

  const fallbackRes = await fetch('https://ipwho.is/', {
    signal: AbortSignal.timeout(5000),
  });
  if (fallbackRes.ok) {
    const ipwho = (await fallbackRes.json()) as {
      success?: boolean;
      city?: string;
      region?: string;
      country?: string;
      latitude?: number;
      longitude?: number;
      timezone?: { id?: string };
    };
    if (ipwho.success && typeof ipwho.latitude === 'number' && typeof ipwho.longitude === 'number') {
      return {
        name: ipwho.city || ipwho.region || ipwho.country || 'Detected Location',
        admin1: ipwho.region,
        country: ipwho.country,
        latitude: ipwho.latitude,
        longitude: ipwho.longitude,
        timezone: ipwho.timezone?.id,
      };
    }
  }

  throw new Error('Automatic location detection is unavailable on this network.');
}

export async function fetchEnvironmentApi(loc: LocationInfo): Promise<EnvironmentalSnapshot> {
  if (!Number.isFinite(loc.latitude) || !Number.isFinite(loc.longitude)) {
    throw new Error('Invalid location coordinates provided.');
  }
  const params = new URLSearchParams({
    lat: String(loc.latitude),
    lon: String(loc.longitude),
    name: loc.name,
  });
  if (loc.country) params.set('country', loc.country);
  if (loc.admin1) params.set('admin1', loc.admin1);

  const snapshot = await apiRequest<EnvironmentalSnapshot>(
    `/api/environment?${params.toString()}`,
    undefined,
    15000
  );

  if (
    !snapshot ||
    typeof snapshot !== 'object' ||
    !snapshot.location ||
    !snapshot.current ||
    !Array.isArray(snapshot.hourly) ||
    !Array.isArray(snapshot.daily)
  ) {
    throw new Error('Received an incomplete environmental response. Please retry or load Demo Mode.');
  }

  return snapshot;
}

export async function fetchOverviewTipsApi(
  env: EnvironmentalSnapshot,
  profile: UserProfile
): Promise<{ recommendations: OverviewRecommendation[]; generatedAt: string }> {
  return apiRequest('/api/ai/overview-tips', {
    method: 'POST',
    body: JSON.stringify({ env, profile }),
  });
}

export async function fetchDailyPlanApi(
  env: EnvironmentalSnapshot,
  profile: UserProfile
): Promise<DailyPlanResult> {
  return apiRequest('/api/ai/daily-planner', {
    method: 'POST',
    body: JSON.stringify({ env, profile }),
  });
}

export async function fetchIndoorGuidanceApi(
  env: EnvironmentalSnapshot,
  profile: UserProfile,
  roomSizeSqFt: number
): Promise<IndoorGuidanceResult> {
  return apiRequest('/api/ai/indoor-guidance', {
    method: 'POST',
    body: JSON.stringify({ env, profile, roomSizeSqFt }),
  });
}

export async function fetchMobilityAdviceApi(
  env: EnvironmentalSnapshot,
  profile: UserProfile,
  distanceKm: number,
  tripPurpose: string
): Promise<MobilityAdviceResult> {
  return apiRequest('/api/ai/mobility-advice', {
    method: 'POST',
    body: JSON.stringify({ env, profile, distanceKm, tripPurpose }),
  });
}

export async function sendChatMessageApi(params: {
  message: string;
  history: ChatMessage[];
  language: ChatLanguage;
  deepThinking: boolean;
  env: EnvironmentalSnapshot;
  profile: UserProfile;
}): Promise<{ reply: string; language: ChatLanguage; timestamp: string }> {
  return apiRequest('/api/ai/chat', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}
