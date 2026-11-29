import type { AlertEvent, AlertPreferences, EnvironmentalSnapshot } from '../types/breathewise';

export interface AqiCategoryInfo {
  label: string;
  shortLabel: string;
  range: string;
  textColor: string;
  accentHex: string;
  ringColor: string;
  surfaceTint: string;
  guidance: string;
  sensitiveGuidance: string;
  activitySuggestions: string[];
}

interface Breakpoint {
  cLow: number;
  cHigh: number;
  iLow: number;
  iHigh: number;
}

const PM25_EPA_BREAKPOINTS: Breakpoint[] = [
  { cLow: 0.0, cHigh: 9.0, iLow: 0, iHigh: 50 },
  { cLow: 9.1, cHigh: 35.4, iLow: 51, iHigh: 100 },
  { cLow: 35.5, cHigh: 55.4, iLow: 101, iHigh: 150 },
  { cLow: 55.5, cHigh: 125.4, iLow: 151, iHigh: 200 },
  { cLow: 125.5, cHigh: 225.4, iLow: 201, iHigh: 300 },
  { cLow: 225.5, cHigh: 325.4, iLow: 301, iHigh: 400 },
  { cLow: 325.5, cHigh: 500.4, iLow: 401, iHigh: 500 },
];

const PM10_EPA_BREAKPOINTS: Breakpoint[] = [
  { cLow: 0, cHigh: 54, iLow: 0, iHigh: 50 },
  { cLow: 55, cHigh: 154, iLow: 51, iHigh: 100 },
  { cLow: 155, cHigh: 254, iLow: 101, iHigh: 150 },
  { cLow: 255, cHigh: 354, iLow: 151, iHigh: 200 },
  { cLow: 355, cHigh: 424, iLow: 201, iHigh: 300 },
  { cLow: 425, cHigh: 504, iLow: 301, iHigh: 400 },
  { cLow: 505, cHigh: 604, iLow: 401, iHigh: 500 },
];

function interpolateAqi(concentration: number, breakpoints: Breakpoint[]): number {
  for (const bp of breakpoints) {
    if (concentration <= bp.cHigh) {
      const clamped = Math.max(bp.cLow, concentration);
      return Math.round(((bp.iHigh - bp.iLow) / (bp.cHigh - bp.cLow)) * (clamped - bp.cLow) + bp.iLow);
    }
  }
  return 500;
}

export function computeUsAqiFromPm25(pm25: number | null | undefined): number | null {
  if (typeof pm25 !== 'number' || !Number.isFinite(pm25) || pm25 < 0) return null;
  // US EPA truncates PM2.5 to 1 decimal place
  const truncated = Math.floor(pm25 * 10) / 10;
  return interpolateAqi(truncated, PM25_EPA_BREAKPOINTS);
}

export function computeUsAqiFromPm10(pm10: number | null | undefined): number | null {
  if (typeof pm10 !== 'number' || !Number.isFinite(pm10) || pm10 < 0) return null;
  // US EPA truncates PM10 to an integer
  const truncated = Math.floor(pm10);
  return interpolateAqi(truncated, PM10_EPA_BREAKPOINTS);
}

export function computeUsAqiFromPm(
  pm25: number | null | undefined,
  pm10: number | null | undefined
): number | null {
  const aqi25 = computeUsAqiFromPm25(pm25);
  const aqi10 = computeUsAqiFromPm10(pm10);
  if (aqi25 !== null && aqi10 !== null) return Math.max(aqi25, aqi10);
  return aqi25 ?? aqi10 ?? null;
}

export function getUsAqiCategory(aqi: number | null): AqiCategoryInfo {
  if (aqi === null || !Number.isFinite(aqi)) {
    return {
      label: 'Unavailable',
      shortLabel: 'N/A',
      range: '—',
      textColor: 'text-slate-300',
      accentHex: '#94A3B8',
      ringColor: 'stroke-slate-500',
      surfaceTint: 'bg-slate-800/40 border-slate-700/60',
      guidance: 'Air quality reading is currently unavailable for this location.',
      sensitiveGuidance: 'Check local updates before strenuous outdoor exertion.',
      activitySuggestions: [
        'Verify local visibility and traffic smoke before outdoor exercise.',
        'Use kitchen exhaust while cooking indoors.',
      ],
    };
  }

  if (aqi <= 50) {
    return {
      label: 'Good',
      shortLabel: 'Good',
      range: '0–50',
      textColor: 'text-emerald-400',
      accentHex: '#10B981',
      ringColor: 'stroke-emerald-400',
      surfaceTint: 'bg-emerald-950/45 border-emerald-500/35',
      guidance: 'Air quality is satisfactory with minimal risk for outdoor activities.',
      sensitiveGuidance: 'Great window for natural cross-ventilation and outdoor exercise.',
      activitySuggestions: [
        'Ideal for outdoor jogging, cycling, and children’s park play.',
        'Open opposite windows for 20–30 min to refresh indoor air.',
        'Walk or bike short errands instead of driving.',
      ],
    };
  }
  if (aqi <= 100) {
    return {
      label: 'Moderate',
      shortLabel: 'Moderate',
      range: '51–100',
      textColor: 'text-yellow-300',
      accentHex: '#FACC15',
      ringColor: 'stroke-yellow-400',
      surfaceTint: 'bg-yellow-950/40 border-yellow-500/35',
      guidance: 'Acceptable air quality for most people; sensitive individuals should limit prolonged exertion near busy roads.',
      sensitiveGuidance: 'Choose quieter side streets for walks, ventilate briefly midday when breezes disperse haze, and run kitchen exhaust while cooking.',
      activitySuggestions: [
        'Outdoor walks and moderate cycling are fine; pick tree-lined side streets away from heavy diesel traffic.',
        'People with asthma, children, and seniors should take breaks during prolonged vigorous exercise.',
        'Open windows for 15–20 minutes around midday rather than morning or evening rush hours.',
      ],
    };
  }
  if (aqi <= 150) {
    return {
      label: 'Unhealthy for Sensitive Groups',
      shortLabel: 'Sensitive',
      range: '101–150',
      textColor: 'text-orange-400',
      accentHex: '#FB923C',
      ringColor: 'stroke-orange-400',
      surfaceTint: 'bg-orange-950/40 border-orange-500/40',
      guidance: 'Children, older adults, and people with asthma or heart conditions face higher respiratory irritation risk.',
      sensitiveGuidance: 'Keep windows closed during peak traffic, run HEPA filtration in bedrooms, and wear a fitted N95 mask near busy corridors.',
      activitySuggestions: [
        'Switch vigorous runs to indoor workouts or shorter, low-intensity walks.',
        'Keep children’s outdoor play brief and away from main road intersections.',
        'Run True HEPA or MERV-13 filtration in sleeping areas and use kitchen exhaust while cooking.',
      ],
    };
  }
  if (aqi <= 200) {
    return {
      label: 'Unhealthy',
      shortLabel: 'Unhealthy',
      range: '151–200',
      textColor: 'text-red-400',
      accentHex: '#EF4444',
      ringColor: 'stroke-red-400',
      surfaceTint: 'bg-red-950/45 border-red-500/40',
      guidance: 'Everyone may begin to experience health effects; sensitive groups face stronger risks.',
      sensitiveGuidance: 'Close windows, run HEPA filtration, and wear a fitted N95/FFP2 respirator outdoors.',
      activitySuggestions: [
        'Move all cardio and sports indoors; avoid heavy outdoor breathing.',
        'Wear a well-fitted N95/FFP2 mask for necessary outdoor commutes.',
        'Choose enclosed metro/bus transit over cycling or two-wheelers.',
      ],
    };
  }
  if (aqi <= 300) {
    return {
      label: 'Very Unhealthy',
      shortLabel: 'Very Unhealthy',
      range: '201–300',
      textColor: 'text-rose-400',
      accentHex: '#F43F5E',
      ringColor: 'stroke-rose-400',
      surfaceTint: 'bg-rose-950/45 border-rose-500/45',
      guidance: 'Health alert: increased risk of respiratory irritation across the general population.',
      sensitiveGuidance: 'Avoid outdoor exercise completely; keep vulnerable household members indoors with clean air.',
      activitySuggestions: [
        'Cancel outdoor workouts and keep children and seniors indoors.',
        'Seal exterior door drafts and run HEPA purifiers continuously.',
        'Avoid indoor candles, incense, and unvented frying.',
      ],
    };
  }
  return {
    label: 'Hazardous',
    shortLabel: 'Hazardous',
    range: '301+',
    textColor: 'text-red-300',
    accentHex: '#DC2626',
    ringColor: 'stroke-red-500',
    surfaceTint: 'bg-red-950/55 border-red-500/55',
    guidance: 'Emergency conditions: the entire population is likely to be affected by severe smog.',
    sensitiveGuidance: 'Remain indoors with sealed drafts and continuous HEPA filtration; avoid non-essential travel.',
    activitySuggestions: [
      'Stay indoors in a filtered clean-air room and defer non-essential trips.',
      'Wear a sealed N95/FFP2 respirator if stepping outside is unavoidable.',
      'Monitor vulnerable family members closely for respiratory distress.',
    ],
  };
}

export function describeWeatherCode(code: number | null): string {
  if (code === null) return 'Conditions unavailable';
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

export function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return 'Unavailable';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function evaluateThresholdAlerts(
  env: EnvironmentalSnapshot | null,
  prefs: AlertPreferences
): AlertEvent[] {
  if (!env || !prefs.inAppAlertsEnabled) return [];
  const events: AlertEvent[] = [];
  const aqi = env.current.usAqi;
  const pm25 = env.current.pm25;
  const city = env.location.name;
  const ts = env.fetchedAt;

  if (aqi !== null && aqi >= prefs.criticalAqiThreshold) {
    events.push({
      id: `crit-aqi-${city}-${aqi}`,
      level: 'critical',
      title: `Critical AQI Threshold Reached (${aqi} US AQI)`,
      message: `${city} exceeded your critical alert setting of ${prefs.criticalAqiThreshold} US AQI.`,
      action: 'Close exterior windows, activate HEPA filtration on medium/high, and wear an N95 mask outdoors.',
      aqi,
      pm25,
      city,
      timestamp: ts,
    });
  } else if (aqi !== null && aqi >= prefs.warningAqiThreshold) {
    events.push({
      id: `warn-aqi-${city}-${aqi}`,
      level: 'warning',
      title: `Elevated AQI Warning (${aqi} US AQI)`,
      message: `${city} crossed your warning threshold of ${prefs.warningAqiThreshold} US AQI.`,
      action: 'Shift strenuous exercise indoors and minimize roadside exposure for children and seniors.',
      aqi,
      pm25,
      city,
      timestamp: ts,
    });
  }

  if (pm25 !== null && pm25 >= prefs.pm25Threshold) {
    events.push({
      id: `pm25-${city}-${pm25}`,
      level: pm25 >= prefs.pm25Threshold * 1.5 ? 'critical' : 'warning',
      title: `Fine Particulate (PM2.5) Spike: ${pm25.toFixed(1)} µg/m³`,
      message: `PM2.5 is above your ${prefs.pm25Threshold} µg/m³ threshold (WHO 24h guideline is 15 µg/m³).`,
      action: 'Use kitchen exhaust while cooking and avoid incense, candles, or unventilated spaces.',
      aqi,
      pm25,
      city,
      timestamp: ts,
    });
  }

  return events;
}
