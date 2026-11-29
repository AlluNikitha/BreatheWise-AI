import type { DailyForecastPoint, EnvironmentalSnapshot, HourlyDataPoint } from '../types/breathewise';

export function buildDemoSnapshot(): EnvironmentalSnapshot {
  const now = new Date();
  const hourly: HourlyDataPoint[] = [];

  for (let offset = -12; offset <= 36; offset += 1) {
    const dt = new Date(now.getTime() + offset * 3600 * 1000);
    const hour = dt.getHours();
    const isMorningOrNightInversion = hour <= 9 || hour >= 20;
    const baseAqi = isMorningOrNightInversion ? 186 : 138;
    const wave = Math.round(Math.sin((offset + 5) * 0.45) * 18);
    const usAqi = Math.max(85, Math.min(245, baseAqi + wave));
    const pm25 = Number((usAqi * 0.62).toFixed(1));
    const pm10 = Number((pm25 * 1.65).toFixed(1));

    hourly.push({
      time: dt.toISOString(),
      label: dt.toLocaleTimeString('en-US', { hour: 'numeric', hour12: true }),
      isForecast: offset > 0,
      usAqi,
      pm25,
      pm10,
      no2: Number((38 + (isMorningOrNightInversion ? 22 : 6)).toFixed(1)),
      ozone: Number((isMorningOrNightInversion ? 24 : 58).toFixed(1)),
      temperature: Number((14 + (isMorningOrNightInversion ? -3 : 6)).toFixed(1)),
      humidity: isMorningOrNightInversion ? 78 : 52,
      windSpeed: isMorningOrNightInversion ? 4.2 : 9.8,
      precipProb: 5,
    });
  }

  const demoWeatherCodes = [45, 3, 2, 61, 0];
  const daily: DailyForecastPoint[] = Array.from({ length: 5 }).map((_, idx) => {
    const d = new Date(now.getTime() + idx * 86400 * 1000);
    return {
      date: d.toISOString().slice(0, 10),
      label: d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }),
      weatherCode: demoWeatherCodes[idx] ?? 2,
      tempMax: 21 - (idx % 2),
      tempMin: 9 + (idx % 3),
      precipProbMax: idx === 3 ? 65 : 10,
      windSpeedMax: 11 + idx * 1.5,
      uvIndexMax: idx === 4 ? 6.2 : 4.5,
      aqiMax: 205 - idx * 10,
      aqiAvg: 168 - idx * 8,
    };
  });

  return {
    location: {
      name: 'New Delhi (Sample Scenario)',
      admin1: 'Delhi NCR',
      country: 'India',
      latitude: 28.6139,
      longitude: 77.209,
      timezone: 'Asia/Kolkata',
    },
    fetchedAt: now.toISOString(),
    isDemo: true,
    isModelBased: true,
    dataSource: 'DEMO SAMPLE DATA — Simulated Winter Smog Scenario (not live telemetry)',
    coverageNote:
      'Demo mode displays illustrative winter temperature-inversion smog figures for offline testing and presentations.',
    current: {
      time: now.toISOString(),
      usAqi: 184,
      pm25: 114.2,
      pm10: 188.5,
      no2: 54.0,
      ozone: 29.4,
      so2: 18.2,
      co: 1120,
      dust: 44.0,
      uvIndex: 2.1,
      temperature: 13.4,
      apparentTemperature: 12.1,
      humidity: 76,
      windSpeed: 4.8,
      windDirection: 295,
      weatherCode: 45,
    },
    hourly,
    daily,
  };
}
