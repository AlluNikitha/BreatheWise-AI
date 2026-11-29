import { Info, MapPin, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { EnvironmentalSnapshot, LocationInfo } from '../types/breathewise';
import { formatTimestamp, getUsAqiCategory } from '../utils/aqi';
import { LocationSelector } from './LocationSelector';
import { PollutionMap } from './PollutionMap';

interface LiveAirQualityViewProps {
  env: EnvironmentalSnapshot | null;
  loadingEnv: boolean;
  envError: string | null;
  onRetryEnv: () => void;
  currentLocation: LocationInfo;
  onSelectLocation: (loc: LocationInfo) => void;
  isDemoMode: boolean;
  onExitDemoMode: () => void;
}

type ChartMetric = 'usAqi' | 'pm25' | 'pm10' | 'no2' | 'ozone';

const METRIC_META: Record<
  ChartMetric,
  { label: string; unit: string; color: string; whoNote: string }
> = {
  usAqi: {
    label: 'US AQI',
    unit: 'Index',
    color: '#10B981',
    whoNote: 'US EPA Air Quality Index (0–50 Good · 101–150 Sensitive · 151+ Unhealthy)',
  },
  pm25: {
    label: 'PM2.5',
    unit: 'µg/m³',
    color: '#2DD4BF',
    whoNote: 'WHO 24-hour guideline: 15 µg/m³ · Annual guideline: 5 µg/m³',
  },
  pm10: {
    label: 'PM10',
    unit: 'µg/m³',
    color: '#F59E0B',
    whoNote: 'WHO 24-hour guideline: 45 µg/m³',
  },
  no2: {
    label: 'NO2',
    unit: 'µg/m³',
    color: '#FB923C',
    whoNote: 'Traffic-linked nitrogen dioxide · WHO 24-hour guideline: 25 µg/m³',
  },
  ozone: {
    label: 'O3 Ozone',
    unit: 'µg/m³',
    color: '#38BDF8',
    whoNote: 'Ground-level photochemical ozone · WHO 8-hour peak guideline: 100 µg/m³',
  },
};

export function LiveAirQualityView({
  env,
  loadingEnv,
  envError,
  onRetryEnv,
  currentLocation,
  onSelectLocation,
  isDemoMode,
  onExitDemoMode,
}: LiveAirQualityViewProps) {
  const [selectedMetric, setSelectedMetric] = useState<ChartMetric>('usAqi');
  const [windowFilter, setWindowFilter] = useState<'all' | 'observed' | 'forecast'>('all');

  const meta = METRIC_META[selectedMetric];
  const aqiCat = getUsAqiCategory(env?.current.usAqi ?? null);

  const filteredSeries = env
    ? env.hourly.filter((pt) => {
        if (windowFilter === 'observed') return !pt.isForecast;
        if (windowFilter === 'forecast') return pt.isForecast;
        return true;
      })
    : [];

  const forecastStartLabel =
    windowFilter === 'all' ? filteredSeries.find((p) => p.isForecast)?.label : undefined;

  const pollutantRows = env
    ? [
        {
          name: 'Fine Particulates (PM2.5)',
          value: env.current.pm25,
          unit: 'µg/m³',
          guideline: 'WHO 24h ≤ 15 µg/m³',
          note: 'Penetrates deep into lungs and bloodstream; main winter smog driver.',
        },
        {
          name: 'Coarse Particulates (PM10)',
          value: env.current.pm10,
          unit: 'µg/m³',
          guideline: 'WHO 24h ≤ 45 µg/m³',
          note: 'Road dust, construction particles, and smoke.',
        },
        {
          name: 'Nitrogen Dioxide (NO2)',
          value: env.current.no2,
          unit: 'µg/m³',
          guideline: 'WHO 24h ≤ 25 µg/m³',
          note: 'Combustion gas peaking along busy corridors during rush hours.',
        },
        {
          name: 'Ground-Level Ozone (O3)',
          value: env.current.ozone,
          unit: 'µg/m³',
          guideline: 'WHO 8h ≤ 100 µg/m³',
          note: 'Forms in sunlight from NOₓ and VOCs; typically peaks in afternoon.',
        },
        {
          name: 'Sulfur Dioxide (SO2)',
          value: env.current.so2,
          unit: 'µg/m³',
          guideline: 'WHO 24h ≤ 40 µg/m³',
          note: 'Industrial and diesel fuel combustion indicator.',
        },
        {
          name: 'Carbon Monoxide (CO)',
          value: env.current.co,
          unit: 'µg/m³',
          guideline: 'WHO 24h ≤ 4,000 µg/m³',
          note: 'Incomplete combustion gas in congested or unventilated areas.',
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      {/* Header & City Search */}
      <div className="glass-surface rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold text-[#F2F7F4]">
              Live Air Quality &amp; Atmospheric Map
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Real-time Open-Meteo Copernicus CAMS atmospheric chemistry, multi-day forecast, and geospatial coverage
            </p>
          </div>
          {env && (
            <button
              type="button"
              onClick={onRetryEnv}
              disabled={loadingEnv}
              className="px-3.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingEnv ? 'animate-spin' : ''}`} />
              <span>Sync Readings</span>
            </button>
          )}
        </div>

        <LocationSelector
          currentLocation={currentLocation}
          onSelectLocation={onSelectLocation}
          isDemoMode={isDemoMode}
          onExitDemoMode={onExitDemoMode}
        />

        {env && (
          <div className="rounded-xl bg-white/4 border border-white/8 px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-2 text-xs text-slate-300">
            <div className="flex items-start gap-2">
              <Info className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
              <span>
                <strong>Model-Based Estimate:</strong> {env.coverageNote}
              </span>
            </div>
            <div className="flex items-center gap-2 font-mono tabular-nums text-slate-400 shrink-0">
              <MapPin className="w-3.5 h-3.5 text-emerald-400" />
              <span>
                {env.location.latitude.toFixed(4)}, {env.location.longitude.toFixed(4)}
              </span>
              <span aria-hidden="true">·</span>
              <span>{formatTimestamp(env.fetchedAt)}</span>
            </div>
          </div>
        )}

        {envError && !isDemoMode && (
          <div className="rounded-xl border border-amber-500/35 bg-amber-950/30 p-4 text-xs text-amber-200">
            {envError}
          </div>
        )}
      </div>

      {env && (
        <>
          {/* US AQI Summary + Interactive Historical/Forecast Chart */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-4 glass-surface rounded-2xl p-6 space-y-4">
              <div className="text-xs text-slate-400">
                {env.location.name}
                {env.location.country ? `, ${env.location.country}` : ''} · US EPA AQI Scale (not CPCB)
              </div>
              <div className="flex items-baseline gap-3">
                <span className="text-5xl font-bold font-mono tabular-nums text-[#F2F7F4]">
                  {env.current.usAqi !== null ? Math.round(env.current.usAqi) : 'N/A'}
                </span>
                <span className={`text-base font-semibold ${aqiCat.textColor}`}>{aqiCat.label}</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">{aqiCat.guidance}</p>

              <div className="pt-3 border-t border-white/8 space-y-2">
                <div className="text-xs font-semibold text-[#ECF3EF]">Recommended Precautions</div>
                <p className="text-xs text-slate-300 leading-relaxed">{aqiCat.sensitiveGuidance}</p>
              </div>

              <div className="pt-3 border-t border-white/8 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <div className="text-slate-400">Dust Concentration</div>
                  <div className="font-mono tabular-nums text-[#ECF3EF] font-semibold mt-0.5">
                    {env.current.dust !== null ? `${env.current.dust.toFixed(1)} µg/m³` : 'Unavailable'}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">UV Index</div>
                  <div className="font-mono tabular-nums text-[#ECF3EF] font-semibold mt-0.5">
                    {env.current.uvIndex !== null ? env.current.uvIndex.toFixed(1) : 'Unavailable'}
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-8 glass-surface rounded-2xl p-6 space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5 bg-[#08120E] p-1 rounded-xl border border-white/8">
                  {(Object.keys(METRIC_META) as ChartMetric[]).map((mKey) => (
                    <button
                      key={mKey}
                      type="button"
                      onClick={() => setSelectedMetric(mKey)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                        selectedMetric === mKey
                          ? 'bg-emerald-500 text-[#06120D]'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {METRIC_META[mKey].label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1 bg-[#08120E] p-1 rounded-xl border border-white/8 self-start">
                  {(
                    [
                      { id: 'all', label: 'Past + Forecast' },
                      { id: 'observed', label: 'Past 24h' },
                      { id: 'forecast', label: 'Forecast' },
                    ] as const
                  ).map((seg) => (
                    <button
                      key={seg.id}
                      type="button"
                      onClick={() => setWindowFilter(seg.id)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                        windowFilter === seg.id
                          ? 'bg-white/12 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {seg.label}
                    </button>
                  ))}
                </div>
              </div>

              <p className="text-xs text-slate-400">{meta.whoNote}</p>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height={256} minWidth={0}>
                  <LineChart data={filteredSeries} margin={{ top: 10, right: 14, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis
                      dataKey="label"
                      stroke="#94A39B"
                      fontSize={11}
                      tickLine={false}
                      minTickGap={26}
                    />
                    <YAxis stroke="#94A39B" fontSize={11} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0C1813',
                        borderColor: 'rgba(255,255,255,0.12)',
                        borderRadius: '10px',
                        fontSize: '12px',
                        color: '#ECF3EF',
                      }}
                      formatter={(val: unknown, _name: unknown, props: { payload?: { isForecast?: boolean } }) => [
                        `${val ?? 'N/A'} ${meta.unit}`,
                        `${meta.label} (${props.payload?.isForecast ? 'Forecast' : 'Model Observation'})`,
                      ]}
                    />
                    {forecastStartLabel && (
                      <ReferenceLine
                        x={forecastStartLabel}
                        stroke="#2DD4BF"
                        strokeDasharray="4 4"
                        label={{
                          value: 'Forecast starts',
                          fill: '#2DD4BF',
                          fontSize: 10,
                          position: 'insideTopRight',
                        }}
                      />
                    )}
                    <Line
                      type="monotone"
                      dataKey={selectedMetric}
                      stroke={meta.color}
                      strokeWidth={2.2}
                      dot={false}
                      connectNulls
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Pollutant Table */}
          <div className="glass-surface rounded-2xl p-6 space-y-4">
            <div>
              <h3 className="text-lg font-semibold text-[#ECF3EF]">Pollutant Breakdown</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Missing readings are explicitly shown as Unavailable rather than interpolated or invented
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/10 text-xs text-slate-400">
                    <th className="py-2.5 pr-4 font-medium">Pollutant</th>
                    <th className="py-2.5 px-4 font-medium text-right">Current Reading</th>
                    <th className="py-2.5 px-4 font-medium">Reference Threshold</th>
                    <th className="py-2.5 pl-4 font-medium">Sources &amp; Health Context</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/6 text-xs">
                  {pollutantRows.map((row) => (
                    <tr key={row.name} className="hover:bg-white/3 transition-colors">
                      <td className="py-3 pr-4 font-medium text-[#ECF3EF] whitespace-nowrap">
                        {row.name}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-emerald-300 whitespace-nowrap">
                        {row.value !== null ? `${row.value.toFixed(1)} ${row.unit}` : 'Unavailable'}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-300 whitespace-nowrap">
                        {row.guideline}
                      </td>
                      <td className="py-3 pl-4 text-slate-400 min-w-[240px]">{row.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Interactive Leaflet + OSM Map */}
          <PollutionMap env={env} />
        </>
      )}
    </div>
  );
}
