import { isIP } from 'node:net';
import { computeUsAqiFromPm } from '../../src/utils/aqi.ts';
import type {
  DailyForecastPoint,
  EnvironmentalSnapshot,
  HourlyDataPoint,
  LocationInfo,
} from '../../src/types/breathewise.ts';

interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

const geoCache = new Map<string, CacheEntry<LocationInfo[]>>();
const envCache = new Map<string, CacheEntry<EnvironmentalSnapshot>>();

const GEO_TTL_MS = 15 * 60 * 1000;
const ENV_TTL_MS = 5 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 9000;

function roundCoord(val: number): string {
  return val.toFixed(3);
}

function isPublicIpAddress(rawIp: string): boolean {
  const ip = rawIp.trim().replace(/^::ffff:/, '');
  const version = isIP(ip);
  if (version === 0) return false;
  if (version === 4) {
    if (
      ip.startsWith('127.') ||
      ip.startsWith('10.') ||
      ip.startsWith('192.168.') ||
      ip.startsWith('169.254.') ||
      ip === '0.0.0.0'
    ) {
      return false;
    }
    const octets = ip.split('.').map(Number);
    if (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) {
      return false;
    }
    return true;
  }
  const lower = ip.toLowerCase();
  if (lower === '::1' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80:')) {
    return false;
  }
  return true;
}

function formatHourLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return iso.slice(11, 16) || iso;
  }
  return d.toLocaleTimeString('en-US', {
    hour: 'numeric',
    hour12: true,
  });
}

function formatDayLabel(isoDate: string): string {
  const d = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(d.getTime())) {
    return isoDate;
  }
  return d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

async function fetchJsonWithTimeout(url: string, headers?: Record<string, string>): Promise<unknown> {
  const response = await fetch(url, {
    headers: {
      Accept: 'application/json',
      ...headers,
    },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Upstream API responded with status ${response.status}`);
  }

  return response.json();
}

export async function searchLocations(query: string): Promise<LocationInfo[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) {
    return [];
  }

  // Support direct coordinate input like "17.385, 78.4867" or "28.61 77.20"
  const coordMatch = trimmed.match(/^\s*(-?\d{1,2}(?:\.\d+)?)\s*[,\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/);
  if (coordMatch) {
    const lat = Number(coordMatch[1]);
    const lon = Number(coordMatch[2]);
    if (Number.isFinite(lat) && Number.isFinite(lon) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180) {
      const resolved = await reverseGeocode(lat, lon);
      return [resolved];
    }
  }

  const cacheKey = trimmed.toLowerCase();
  const cached = geoCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(trimmed)}&count=8&language=en&format=json`;
  const data = (await fetchJsonWithTimeout(url)) as {
    results?: Array<{
      name: string;
      country?: string;
      admin1?: string;
      latitude: number;
      longitude: number;
      timezone?: string;
    }>;
  };

  const results: LocationInfo[] = (data.results ?? []).map((item) => ({
    name: item.name,
    country: item.country,
    admin1: item.admin1,
    latitude: item.latitude,
    longitude: item.longitude,
    timezone: item.timezone,
  }));

  geoCache.set(cacheKey, {
    expiresAt: Date.now() + GEO_TTL_MS,
    value: results,
  });

  return results;
}

export async function reverseGeocode(lat: number, lon: number): Promise<LocationInfo> {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&zoom=10`;
    const data = (await fetchJsonWithTimeout(url, {
      'User-Agent': 'BreatheWiseAI/1.0 (Climate Tech Assistant)',
    })) as {
      address?: {
        city?: string;
        town?: string;
        village?: string;
        state_district?: string;
        state?: string;
        country?: string;
      };
      name?: string;
    };

    const addr = data.address ?? {};
    const cityName =
      addr.city || addr.town || addr.village || addr.state_district || data.name || 'Current Location';

    return {
      name: cityName,
      admin1: addr.state,
      country: addr.country,
      latitude: lat,
      longitude: lon,
    };
  } catch {
    return {
      name: `Coordinates (${lat.toFixed(2)}, ${lon.toFixed(2)})`,
      latitude: lat,
      longitude: lon,
    };
  }
}

export async function locateByIp(rawIp?: string): Promise<LocationInfo | null> {
  if (!rawIp) return null;
  const cleanIp = rawIp.trim().replace(/^::ffff:/, '');
  if (!isPublicIpAddress(cleanIp)) {
    return null;
  }

  try {
    const geojs = (await fetchJsonWithTimeout(
      `https://get.geojs.io/v1/ip/geo/${encodeURIComponent(cleanIp)}.json`
    )) as {
      city?: string;
      region?: string;
      country?: string;
      latitude?: string | number;
      longitude?: string | number;
      timezone?: string;
    };

    const lat = Number(geojs.latitude);
    const lon = Number(geojs.longitude);
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      return {
        name: geojs.city || geojs.region || geojs.country || 'Detected Location',
        admin1: geojs.region,
        country: geojs.country,
        latitude: lat,
        longitude: lon,
        timezone: geojs.timezone,
      };
    }
  } catch {
    // Try secondary provider below
  }

  try {
    const ipwho = (await fetchJsonWithTimeout(
      `https://ipwho.is/${encodeURIComponent(cleanIp)}`
    )) as {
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
  } catch {
    // Ignore secondary failure
  }

  return null;
}

export async function getEnvironmentalSnapshot(
  lat: number,
  lon: number,
  locationName?: string,
  country?: string,
  admin1?: string
): Promise<EnvironmentalSnapshot> {
  const key = `${roundCoord(lat)},${roundCoord(lon)}`;
  const cached = envCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return {
      ...cached.value,
      location: {
        ...cached.value.location,
        name: locationName || cached.value.location.name,
        country: country ?? cached.value.location.country,
        admin1: admin1 ?? cached.value.location.admin1,
      },
    };
  }

  const aqUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&current=us_aqi,pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone,dust,uv_index&hourly=pm10,pm2_5,nitrogen_dioxide,ozone,us_aqi&timezone=auto&past_days=1&forecast_days=5`;
  const wxUrl = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&current=temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,wind_direction_10m,weather_code&hourly=temperature_2m,relative_humidity_2m,wind_speed_10m,precipitation_probability&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max,uv_index_max&timezone=auto&past_days=1&forecast_days=5`;

  const [aqSettled, wxSettled] = await Promise.allSettled([
    fetchJsonWithTimeout(aqUrl),
    fetchJsonWithTimeout(wxUrl),
  ]);

  if (aqSettled.status === 'rejected' && wxSettled.status === 'rejected') {
    throw new Error(
      `Open-Meteo Air Quality & Weather services are temporarily unreachable (${aqSettled.reason instanceof Error ? aqSettled.reason.message : 'upstream error'}).`
    );
  }

  const aqRaw = aqSettled.status === 'fulfilled' ? aqSettled.value : {};
  const wxRaw = wxSettled.status === 'fulfilled' ? wxSettled.value : {};
  const aqAvailable = aqSettled.status === 'fulfilled';
  const wxAvailable = wxSettled.status === 'fulfilled';

  const aq = aqRaw as {
    timezone?: string;
    current?: Record<string, number | string | null>;
    hourly?: {
      time?: string[];
      us_aqi?: Array<number | null>;
      pm2_5?: Array<number | null>;
      pm10?: Array<number | null>;
      nitrogen_dioxide?: Array<number | null>;
      ozone?: Array<number | null>;
    };
  };

  const wx = wxRaw as {
    timezone?: string;
    current?: Record<string, number | string | null>;
    hourly?: {
      time?: string[];
      temperature_2m?: Array<number | null>;
      relative_humidity_2m?: Array<number | null>;
      wind_speed_10m?: Array<number | null>;
      precipitation_probability?: Array<number | null>;
    };
    daily?: {
      time?: string[];
      weather_code?: Array<number | null>;
      temperature_2m_max?: Array<number | null>;
      temperature_2m_min?: Array<number | null>;
      precipitation_probability_max?: Array<number | null>;
      wind_speed_10m_max?: Array<number | null>;
      uv_index_max?: Array<number | null>;
    };
  };

  const currentTimeStr =
    typeof aq.current?.time === 'string'
      ? aq.current.time
      : typeof wx.current?.time === 'string'
      ? wx.current.time
      : new Date().toISOString();

  const currentEpoch = Date.parse(currentTimeStr) || Date.now();

  const wxHourlyMap = new Map<
    string,
    { temp: number | null; humidity: number | null; wind: number | null; precip: number | null }
  >();
  const wxTimes = wx.hourly?.time ?? [];
  for (let i = 0; i < wxTimes.length; i += 1) {
    wxHourlyMap.set(wxTimes[i], {
      temp: wx.hourly?.temperature_2m?.[i] ?? null,
      humidity: wx.hourly?.relative_humidity_2m?.[i] ?? null,
      wind: wx.hourly?.wind_speed_10m?.[i] ?? null,
      precip: wx.hourly?.precipitation_probability?.[i] ?? null,
    });
  }

  const numOrNull = (v: unknown): number | null =>
    typeof v === 'number' && Number.isFinite(v) ? v : null;

  const aqTimes = aq.hourly?.time ?? [];
  const baseTimes = aqTimes.length > 0 ? aqTimes : wxTimes;
  const hourly: HourlyDataPoint[] = [];
  const dailyAqiBuckets = new Map<string, number[]>();

  for (let i = 0; i < baseTimes.length; i += 1) {
    const t = baseTimes[i];
    const epoch = Date.parse(t);
    const isForecast = Number.isNaN(epoch) ? false : epoch > currentEpoch;
    const wxMatch = wxHourlyMap.get(t);
    const pm25Val = aqAvailable ? numOrNull(aq.hourly?.pm2_5?.[i]) : null;
    const pm10Val = aqAvailable ? numOrNull(aq.hourly?.pm10?.[i]) : null;
    const rawAqi = aqAvailable ? numOrNull(aq.hourly?.us_aqi?.[i]) : null;
    const aqiVal = rawAqi ?? computeUsAqiFromPm(pm25Val, pm10Val);

    const dateKey = t.slice(0, 10);
    if (typeof aqiVal === 'number') {
      const arr = dailyAqiBuckets.get(dateKey) ?? [];
      arr.push(aqiVal);
      dailyAqiBuckets.set(dateKey, arr);
    }

    hourly.push({
      time: t,
      label: formatHourLabel(t),
      isForecast,
      usAqi: aqiVal,
      pm25: pm25Val,
      pm10: pm10Val,
      no2: aqAvailable ? numOrNull(aq.hourly?.nitrogen_dioxide?.[i]) : null,
      ozone: aqAvailable ? numOrNull(aq.hourly?.ozone?.[i]) : null,
      temperature: wxMatch?.temp ?? null,
      humidity: wxMatch?.humidity ?? null,
      windSpeed: wxMatch?.wind ?? null,
      precipProb: wxMatch?.precip ?? null,
    });
  }

  const dailyTimes = wx.daily?.time ?? [];
  const daily: DailyForecastPoint[] = dailyTimes.map((date, idx) => {
    const bucket = dailyAqiBuckets.get(date) ?? [];
    const aqiMax = bucket.length > 0 ? Math.max(...bucket) : null;
    const aqiAvg =
      bucket.length > 0 ? Math.round(bucket.reduce((sum, n) => sum + n, 0) / bucket.length) : null;

    return {
      date,
      label: formatDayLabel(date),
      weatherCode: wx.daily?.weather_code?.[idx] ?? null,
      tempMax: wx.daily?.temperature_2m_max?.[idx] ?? null,
      tempMin: wx.daily?.temperature_2m_min?.[idx] ?? null,
      precipProbMax: wx.daily?.precipitation_probability_max?.[idx] ?? null,
      windSpeedMax: wx.daily?.wind_speed_10m_max?.[idx] ?? null,
      uvIndexMax: wx.daily?.uv_index_max?.[idx] ?? null,
      aqiMax,
      aqiAvg,
    };
  });

  const currentPm25 = numOrNull(aq.current?.pm2_5);
  const currentPm10 = numOrNull(aq.current?.pm10);
  const currentUsAqi = numOrNull(aq.current?.us_aqi) ?? computeUsAqiFromPm(currentPm25, currentPm10);

  const partialNote =
    !aqAvailable
      ? 'Air quality feed was temporarily unavailable for this request; weather telemetry remains live.'
      : !wxAvailable
      ? 'Weather forecast feed was temporarily unavailable for this request; air quality telemetry remains live.'
      : 'Atmospheric chemistry values are model-based gridded estimates (~11 km–40 km resolution) rather than physical roadside monitoring station sensors.';

  const snapshot: EnvironmentalSnapshot = {
    location: {
      name: locationName || `Location (${lat.toFixed(2)}, ${lon.toFixed(2)})`,
      country,
      admin1,
      latitude: lat,
      longitude: lon,
      timezone: aq.timezone || wx.timezone,
    },
    fetchedAt: new Date().toISOString(),
    isDemo: false,
    isModelBased: true,
    dataSource: 'Open-Meteo Copernicus CAMS Air Quality & Weather Forecast APIs',
    coverageNote: partialNote,
    current: {
      time: currentTimeStr,
      usAqi: currentUsAqi,
      pm25: currentPm25,
      pm10: currentPm10,
      no2: numOrNull(aq.current?.nitrogen_dioxide),
      ozone: numOrNull(aq.current?.ozone),
      so2: numOrNull(aq.current?.sulphur_dioxide),
      co: numOrNull(aq.current?.carbon_monoxide),
      dust: numOrNull(aq.current?.dust),
      uvIndex: numOrNull(aq.current?.uv_index),
      temperature: numOrNull(wx.current?.temperature_2m),
      apparentTemperature: numOrNull(wx.current?.apparent_temperature),
      humidity: numOrNull(wx.current?.relative_humidity_2m),
      windSpeed: numOrNull(wx.current?.wind_speed_10m),
      windDirection: numOrNull(wx.current?.wind_direction_10m),
      weatherCode: numOrNull(wx.current?.weather_code),
    },
    hourly,
    daily,
  };

  if (aqAvailable && wxAvailable) {
    envCache.set(key, {
      expiresAt: Date.now() + ENV_TTL_MS,
      value: snapshot,
    });
  }

  return snapshot;
}
