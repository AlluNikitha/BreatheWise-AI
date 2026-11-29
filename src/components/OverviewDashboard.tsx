import {
  Activity,
  AlertCircle,
  ArrowRight,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSun,
  Droplets,
  Leaf,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Sun,
  Thermometer,
  Wind,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useRef, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  DailyForecastPoint,
  EnvironmentalSnapshot,
  LocationInfo,
  LoggedImpactActivity,
  OverviewRecommendation,
  UserProfile,
} from '../types/breathewise';
import { describeWeatherCode, formatTimestamp, getUsAqiCategory } from '../utils/aqi';
import { AqiGauge } from './AqiGauge';
import { LocationSelector } from './LocationSelector';

interface OverviewDashboardProps {
  env: EnvironmentalSnapshot | null;
  loadingEnv: boolean;
  envError: string | null;
  onRetryEnv: () => void;
  currentLocation: LocationInfo;
  onSelectLocation: (loc: LocationInfo) => void;
  isDemoMode: boolean;
  onEnableDemoMode: () => void;
  onExitDemoMode: () => void;
  profile: UserProfile;
  recommendations: OverviewRecommendation[];
  loadingTips: boolean;
  tipsError: string | null;
  onRefreshTips: () => void;
  activities: LoggedImpactActivity[];
  onNavigate: (tab: string) => void;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function OverviewDashboard({
  env,
  loadingEnv,
  envError,
  onRetryEnv,
  currentLocation,
  onSelectLocation,
  isDemoMode,
  onEnableDemoMode,
  onExitDemoMode,
  profile,
  recommendations,
  loadingTips,
  tipsError,
  onRefreshTips,
  activities,
  onNavigate,
}: OverviewDashboardProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const locationSearchRef = useRef<HTMLInputElement>(null);
  const shouldReduceMotion = useReducedMotion();

  const totalCo2Saved = activities.reduce((acc, item) => acc + item.estimatedCo2SavedKg, 0);
  const totalPoints = activities.reduce((acc, item) => acc + item.points, 0);

  const chartSlice = env
    ? env.hourly.filter((_, idx) => idx % 2 === 0).slice(0, 24)
    : [];
  const forecastBoundary = chartSlice.find((p) => p.isForecast)?.label;

  const todayIsoDate = (env?.current.time ?? new Date().toISOString()).slice(0, 10);
  const todayIdx = env ? env.daily.findIndex((d) => d.date === todayIsoDate) : -1;
  const fiveDayForecast = env
    ? todayIdx >= 0
      ? env.daily.slice(todayIdx, todayIdx + 5)
      : env.daily.slice(0, 5)
    : [];

  const aqiCat = getUsAqiCategory(env?.current.usAqi ?? null);

  return (
    <div className="space-y-6">
      {/* Welcome & Interactive Location Switcher Hero */}
      <section className="relative rounded-2xl border border-white/10 bg-[#0A1813]">
        <div className="absolute inset-0 rounded-2xl overflow-hidden pointer-events-none">
          {!heroImgFailed ? (
            <img
              src="/src/assets/images/hero_clean_city_1795884269883.jpg"
              alt="Evergreen urban skyline at dawn"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="w-full h-full object-cover opacity-35"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-emerald-950/60 via-[#0A1813] to-teal-950/40" />
          )}
          <div className="absolute inset-0 bg-gradient-to-r from-[#07100D]/95 via-[#07100D]/82 to-[#07100D]/70" />
        </div>

        <div className="relative p-6 lg:p-8 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-300/90">
                <button
                  type="button"
                  onClick={() => locationSearchRef.current?.focus()}
                  className="inline-flex items-center gap-1.5 text-emerald-300 hover:text-emerald-200 underline decoration-emerald-500/40 underline-offset-4 transition-colors"
                >
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {currentLocation.name}
                    {currentLocation.country ? `, ${currentLocation.country}` : ''}
                  </span>
                </button>
                <span aria-hidden="true">·</span>
                <span>
                  {isDemoMode
                    ? 'DEMO DATA · Simulated Sample'
                    : 'Modelled Current + Forecast (Open-Meteo)'}
                </span>
                {env && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">Updated {formatTimestamp(env.fetchedAt)}</span>
                  </>
                )}
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#F2F7F4] tracking-tight text-balance">
                {getGreeting()}
                {profile.name ? `, ${profile.name}` : ''}. Here is your air quality brief.
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                {env
                  ? aqiCat.sensitiveGuidance
                  : 'Select your city or share your location to load live Open-Meteo air quality and weather intelligence.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {!isDemoMode && (
                <button
                  type="button"
                  onClick={onEnableDemoMode}
                  className="px-3.5 py-2.5 rounded-xl bg-white/8 hover:bg-white/14 border border-white/12 text-slate-200 text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap transition-colors"
                >
                  <span>Preview Delhi Smog Demo</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('planner')}
                className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#06120D] text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors"
              >
                <span>
                  {profile.onboardingCompleted ? 'Open My Daily Planner' : 'Personalize Daily Planner'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <LocationSelector
            currentLocation={currentLocation}
            onSelectLocation={onSelectLocation}
            isDemoMode={isDemoMode}
            onExitDemoMode={onExitDemoMode}
            inputRef={locationSearchRef}
          />
        </div>
      </section>

      {/* Error State for Live API */}
      {envError && !isDemoMode && (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-950/30 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-semibold text-amber-200">
                Live environmental service unavailable
              </h3>
              <p className="text-xs text-slate-300 mt-1">{envError}</p>
            </div>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onRetryEnv}
              className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white whitespace-nowrap"
            >
              Retry Live Fetch
            </button>
            <button
              type="button"
              onClick={onEnableDemoMode}
              className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#07100D] text-xs font-semibold whitespace-nowrap"
            >
              Load Labelled Demo Sample
            </button>
          </div>
        </div>
      )}

      {/* Loading Skeleton */}
      {loadingEnv && !env && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 glass-surface rounded-2xl p-6 h-72 animate-pulse bg-white/5" />
          <div className="lg:col-span-8 glass-surface rounded-2xl p-6 h-72 animate-pulse bg-white/5" />
        </div>
      )}

      {/* Primary KPI & Hourly Trend */}
      {env && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* AQI Gauge Surface */}
            <div className="lg:col-span-4 glass-surface rounded-2xl p-6 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-semibold text-[#ECF3EF]">Current Air Quality</h3>
                <button
                  type="button"
                  onClick={onRetryEnv}
                  className="text-xs text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingEnv ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              </div>

              <AqiGauge usAqi={env.current.usAqi} pm25={env.current.pm25} />

              <div className="pt-3 border-t border-white/8 text-[11px] text-slate-400 space-y-1">
                <div className="truncate text-slate-300">{env.dataSource}</div>
                <div>
                  Scale: <strong className="text-slate-200">US EPA AQI</strong> (not Indian CPCB AQI)
                </div>
                <div>
                  Status:{' '}
                  {env.isDemo
                    ? 'DEMO DATA (illustrative simulation)'
                    : `Modelled current hour (${formatTimestamp(env.current.time)}) + 5-day forecast`}
                </div>
                <div className="font-mono tabular-nums">
                  Last updated: {formatTimestamp(env.fetchedAt)}
                </div>
              </div>
            </div>

            {/* Pollutants + Weather + Hourly Chart */}
            <div className="lg:col-span-8 glass-surface rounded-2xl p-6 flex flex-col justify-between space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                <MetricCell
                  label="PM2.5"
                  value={env.current.pm25 !== null ? `${env.current.pm25.toFixed(1)}` : 'N/A'}
                  unit="µg/m³"
                />
                <MetricCell
                  label="PM10"
                  value={env.current.pm10 !== null ? `${env.current.pm10.toFixed(1)}` : 'N/A'}
                  unit="µg/m³"
                />
                <MetricCell
                  label="NO2"
                  value={env.current.no2 !== null ? `${env.current.no2.toFixed(1)}` : 'N/A'}
                  unit="µg/m³"
                />
                <MetricCell
                  label="O3 Ozone"
                  value={env.current.ozone !== null ? `${env.current.ozone.toFixed(1)}` : 'N/A'}
                  unit="µg/m³"
                />
                <MetricCell
                  label="Temp"
                  value={env.current.temperature !== null ? `${env.current.temperature.toFixed(1)}°` : 'N/A'}
                  unit={describeWeatherCode(env.current.weatherCode)}
                  icon={<Thermometer className="w-3.5 h-3.5 text-teal-400" />}
                />
                <MetricCell
                  label="Humidity"
                  value={env.current.humidity !== null ? `${Math.round(env.current.humidity)}%` : 'N/A'}
                  unit="Relative"
                  icon={<Droplets className="w-3.5 h-3.5 text-teal-400" />}
                />
                <MetricCell
                  label="Wind"
                  value={env.current.windSpeed !== null ? `${env.current.windSpeed.toFixed(1)}` : 'N/A'}
                  unit="km/h"
                  icon={<Wind className="w-3.5 h-3.5 text-emerald-400" />}
                />
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[#ECF3EF]">
                      Hourly US AQI Trajectory
                    </h3>
                    <p className="text-xs text-slate-400">
                      Recent model observations followed by forecast hours
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('live')}
                    className="text-xs font-medium text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <span>Explore full telemetry &amp; map</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {chartSlice.length > 0 ? (
                  <motion.div
                    key={`aqi-chart-${env.location.latitude}-${env.location.longitude}-${env.isDemo ? 'demo' : 'live'}`}
                    initial={shouldReduceMotion ? false : { opacity: 0, y: 14, scale: 0.985 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={
                      shouldReduceMotion
                        ? { duration: 0 }
                        : { duration: 0.48, ease: [0.16, 1, 0.3, 1] }
                    }
                    className="h-52 w-full"
                  >
                    <ResponsiveContainer width="100%" height={208} minWidth={0}>
                      <AreaChart data={chartSlice} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                        <defs>
                          <linearGradient id="aqiGradient" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#10B981" stopOpacity={0.42} />
                            <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                        <XAxis
                          dataKey="label"
                          stroke="#94A39B"
                          fontSize={11}
                          tickLine={false}
                          interval="preserveStartEnd"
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
                            `${val ?? 'N/A'} US AQI`,
                            props.payload?.isForecast ? 'Forecast' : 'Observed Estimate',
                          ]}
                        />
                        {forecastBoundary && (
                          <ReferenceLine
                            x={forecastBoundary}
                            stroke="#2DD4BF"
                            strokeDasharray="4 4"
                            label={{
                              value: 'Forecast →',
                              fill: '#2DD4BF',
                              fontSize: 10,
                              position: 'insideTopRight',
                            }}
                          />
                        )}
                        <Area
                          type="monotone"
                          dataKey="usAqi"
                          stroke="#10B981"
                          strokeWidth={2}
                          fill="url(#aqiGradient)"
                          connectNulls
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </motion.div>
                ) : (
                  <div className="h-44 flex items-center justify-center rounded-xl border border-white/8 text-xs text-slate-400">
                    Hourly AQI series unavailable for these coordinates.
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Today's Top 3 AI Recommendations + Impact Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Top 3 AI Recommendations */}
            <div className="lg:col-span-7 glass-surface rounded-2xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold text-[#ECF3EF] flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-emerald-400" />
                    <span>Today&rsquo;s Top 3 AI Recommendations</span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Tailored by Gemini AI from {env.isDemo ? 'DEMO DATA' : 'live'} {env.location.name} readings and your household profile
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onRefreshTips}
                  disabled={loadingTips}
                  className="px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-200 text-xs font-medium whitespace-nowrap shrink-0 disabled:opacity-50 transition-colors"
                >
                  {loadingTips ? 'Analyzing...' : 'Refresh AI Tips'}
                </button>
              </div>

              {tipsError && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-950/25 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-200">
                  <span>{tipsError}</span>
                  <button
                    type="button"
                    onClick={onRefreshTips}
                    disabled={loadingTips}
                    className="px-2.5 py-1 rounded-md bg-amber-500/20 hover:bg-amber-500/30 text-amber-100 font-medium whitespace-nowrap"
                  >
                    Retry
                  </button>
                </div>
              )}

              {loadingTips && recommendations.length === 0 ? (
                <div className="space-y-3">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="h-20 rounded-xl bg-white/5 animate-pulse" />
                  ))}
                </div>
              ) : recommendations.length > 0 ? (
                <div className="divide-y divide-white/8">
                  {recommendations.map((rec, index) => (
                    <div key={`${rec.title}-${index}`} className="py-4 first:pt-1 last:pb-1 space-y-2">
                      <div className="flex items-center justify-between gap-3">
                        <h4 className="text-sm font-semibold text-[#F2F7F4]">
                          0{index + 1}. {rec.title}
                        </h4>
                        <span className="text-xs text-emerald-400 capitalize shrink-0">{rec.category}</span>
                      </div>
                      <p className="text-xs text-slate-200 leading-relaxed">{rec.detail}</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 pt-1 text-[11px] text-slate-300">
                        <div>
                          <span className="text-emerald-300 font-medium">Why: </span>
                          {rec.reason}
                        </div>
                        <div>
                          <span className="text-teal-300 font-medium">Household benefit: </span>
                          {rec.householdBenefit}
                        </div>
                        <div>
                          <span className="text-emerald-300 font-medium">Environmental benefit: </span>
                          {rec.environmentalBenefit}
                        </div>
                        <div className="text-slate-400">
                          <span className="text-amber-300/90 font-medium">Limitation: </span>
                          {rec.limitation}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-xl border border-white/8 p-5 text-center space-y-2.5">
                  <p className="text-xs text-slate-300">
                    Generate personalized guidance based on {env.location.name}&rsquo;s current conditions.
                  </p>
                  <button
                    type="button"
                    onClick={onRefreshTips}
                    className="px-4 py-2 rounded-lg bg-emerald-500 text-[#06120D] text-xs font-semibold"
                  >
                    Generate Today&rsquo;s Recommendations
                  </button>
                </div>
              )}
            </div>

            {/* Environmental Impact Summary */}
            <div className="lg:col-span-5 glass-surface rounded-2xl p-6 flex flex-col justify-between space-y-4">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-semibold text-[#ECF3EF] flex items-center gap-2">
                    <Leaf className="w-4 h-4 text-emerald-400" />
                    <span>Your Environmental Impact</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => onNavigate('impact')}
                    className="text-xs text-emerald-400 hover:text-emerald-300 font-medium whitespace-nowrap"
                  >
                    Open Tracker →
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded-xl bg-white/4 border border-white/8 p-3">
                    <div className="text-xs text-slate-400">Logged Actions</div>
                    <div className="text-xl font-bold font-mono tabular-nums text-[#F2F7F4] mt-1">
                      {activities.length}
                    </div>
                  </div>
                  <div className="rounded-xl bg-white/4 border border-white/8 p-3">
                    <div className="text-xs text-slate-400">Est. CO₂ Saved</div>
                    <div className="text-xl font-bold font-mono tabular-nums text-emerald-400 mt-1">
                      {totalCo2Saved.toFixed(1)} kg
                    </div>
                  </div>
                  <div className="rounded-xl bg-white/4 border border-white/8 p-3">
                    <div className="text-xs text-slate-400">Eco Points</div>
                    <div className="text-xl font-bold font-mono tabular-nums text-teal-300 mt-1">
                      {totalPoints}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl bg-white/4 border border-white/8 p-3.5 space-y-1.5">
                  <div className="text-xs font-medium text-[#ECF3EF]">Household Weather &amp; Air Action</div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {aqiCat.activitySuggestions[0]}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/8">
                <button
                  type="button"
                  onClick={() => onNavigate('planner')}
                  className="text-xs text-slate-300 hover:text-white inline-flex items-center gap-1.5"
                >
                  <Activity className="w-3.5 h-3.5 text-emerald-400" />
                  <span>View AI Daily Routine</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('indoor')}
                  className="text-xs text-slate-300 hover:text-white inline-flex items-center gap-1.5"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-teal-400" />
                  <span>Indoor Safety Check</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('chat')}
                  className="text-xs text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1"
                >
                  <span>Ask BreatheWise AI</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Dedicated 5-Day Open-Meteo Weather & Air Forecast */}
          <section className="glass-surface rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-semibold text-[#ECF3EF] flex items-center gap-2">
                  <CloudSun className="w-4 h-4 text-teal-400" />
                  <span>5-Day Weather &amp; Air Forecast</span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Open-Meteo daily forecast for {env.location.name} — plan commutes, rain protection, and outdoor activity
                </p>
              </div>
              <span className="text-xs text-slate-400">
                {env.isDemo ? 'DEMO DATA · Sample 5-day outlook' : 'Forecast · Open-Meteo Weather & CAMS'}
              </span>
            </div>

            {fiveDayForecast.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
                {fiveDayForecast.map((day, idx) => {
                  const dCat = getUsAqiCategory(day.aqiMax);
                  const conditionText = describeWeatherCode(day.weatherCode ?? null);
                  const decisionHint = getDailyDecisionHint(day);
                  return (
                    <div
                      key={day.date}
                      className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${
                        idx === 0
                          ? 'bg-emerald-950/30 border-emerald-500/35'
                          : 'bg-white/4 border-white/8'
                      }`}
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-xs font-semibold text-[#F2F7F4]">
                              {idx === 0 ? `Today · ${day.label}` : day.label}
                            </div>
                            <div className="text-xs text-slate-400 mt-0.5">{conditionText}</div>
                          </div>
                          <div className="shrink-0">{renderWeatherIcon(day.weatherCode ?? null)}</div>
                        </div>

                        <div className="flex items-baseline gap-2 font-mono tabular-nums">
                          <span className="text-2xl font-bold text-[#F2F7F4]">
                            {day.tempMax !== null ? `${Math.round(day.tempMax)}°` : '—'}
                          </span>
                          <span className="text-sm text-slate-400">
                            / {day.tempMin !== null ? `${Math.round(day.tempMin)}°C` : '—'}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 pt-2 border-t border-white/8 text-xs">
                          <div className="flex items-center justify-between gap-1 text-slate-400">
                            <span>Rain</span>
                            <span className="font-mono tabular-nums text-slate-200">
                              {day.precipProbMax !== null ? `${Math.round(day.precipProbMax)}%` : 'N/A'}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-1 text-slate-400">
                            <span>Wind</span>
                            <span className="font-mono tabular-nums text-slate-200">
                              {day.windSpeedMax !== null ? `${Math.round(day.windSpeedMax)} km/h` : 'N/A'}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-1 text-slate-400">
                            <span>Max UV</span>
                            <span className="font-mono tabular-nums text-slate-200">
                              {day.uvIndexMax !== null ? day.uvIndexMax.toFixed(1) : 'N/A'}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-1 text-slate-400">
                            <span>Peak US AQI</span>
                            <span className={`font-mono tabular-nums font-medium ${dCat.textColor}`}>
                              {day.aqiMax !== null ? day.aqiMax : 'N/A'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <p className="text-[11px] text-slate-300 leading-relaxed pt-2 border-t border-white/8">
                        {decisionHint}
                      </p>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-xl border border-white/8 p-5 text-xs text-slate-400">
                5-day weather forecast is temporarily unavailable for these coordinates.
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function MetricCell({
  label,
  value,
  unit,
  icon,
}: {
  label: string;
  value: string;
  unit: string;
  icon?: React.ReactNode;
}) {
  return (
    <div className="rounded-xl bg-white/4 border border-white/8 px-3 py-2.5 flex flex-col justify-between">
      <div className="flex items-center justify-between gap-1 text-xs text-slate-400">
        <span>{label}</span>
        {icon}
      </div>
      <div className="text-lg font-bold font-mono tabular-nums text-[#F2F7F4] mt-1">{value}</div>
      <div className="text-[11px] text-slate-400 truncate">{unit}</div>
    </div>
  );
}

function renderWeatherIcon(code: number | null) {
  const iconClass = 'w-5 h-5';
  if (code === null) return <Cloud className={`${iconClass} text-slate-400`} />;
  if (code === 0) return <Sun className={`${iconClass} text-amber-300`} />;
  if (code <= 3) return <CloudSun className={`${iconClass} text-teal-300`} />;
  if (code === 45 || code === 48) return <CloudFog className={`${iconClass} text-slate-300`} />;
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return <CloudRain className={`${iconClass} text-sky-300`} />;
  }
  if (code >= 71 && code <= 77) return <Snowflake className={`${iconClass} text-cyan-200`} />;
  if (code >= 95) return <CloudLightning className={`${iconClass} text-amber-400`} />;
  return <Cloud className={`${iconClass} text-slate-300`} />;
}

function getDailyDecisionHint(day: DailyForecastPoint): string {
  if (day.aqiMax !== null && day.aqiMax > 150) {
    return 'Keep workouts indoors, run HEPA filtration, and wear an N95 mask outside.';
  }
  if (day.precipProbMax !== null && day.precipProbMax >= 60) {
    return 'High rain likelihood — carry an umbrella and favor enclosed transit.';
  }
  if (day.precipProbMax !== null && day.precipProbMax >= 35) {
    return 'Pack a light rain layer for passing showers during commutes.';
  }
  if (day.uvIndexMax !== null && day.uvIndexMax >= 6) {
    return 'Strong midday UV — schedule outdoor errands early and wear sun protection.';
  }
  if (day.aqiMax !== null && day.aqiMax > 100) {
    return 'Moderate-high particulate peak; children and seniors should ease midday exertion.';
  }
  if (day.windSpeedMax !== null && day.windSpeedMax >= 30) {
    return 'Brisk winds expected — plan sheltered walking or cycling routes.';
  }
  return 'Favorable window for outdoor exercise, walking, and brief cross-ventilation.';
}

