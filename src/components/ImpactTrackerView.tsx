import {
  Award,
  Bike,
  Calendar,
  CheckCircle2,
  Flame,
  Globe,
  Leaf,
  Lock,
  Plus,
  ShieldCheck,
  Sprout,
  Target,
  Trash2,
  Wind,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { EcoActionType, LoggedImpactActivity } from '../types/breathewise';

interface ImpactTrackerViewProps {
  activities: LoggedImpactActivity[];
  onAddActivity: (activity: Omit<LoggedImpactActivity, 'id' | 'timestamp'>) => void;
  onRemoveActivity: (id: string) => void;
  joinedChallenges: string[];
  onToggleChallenge: (id: string) => void;
}

const ACTION_OPTIONS: Array<{
  type: EcoActionType;
  label: string;
  needsDistance: boolean;
  gramsSavedPerKm: number;
  flatCo2Kg: number;
  basePoints: number;
}> = [
  {
    type: 'public_transit',
    label: 'Public Transit (Metro / Bus)',
    needsDistance: true,
    gramsSavedPerKm: 122, // 171 (solo car) - 49 (transit)
    flatCo2Kg: 0,
    basePoints: 20,
  },
  {
    type: 'carpool',
    label: 'Carpool Trip (Shared Ride)',
    needsDistance: true,
    gramsSavedPerKm: 103, // 171 - 68
    flatCo2Kg: 0,
    basePoints: 18,
  },
  {
    type: 'cycling',
    label: 'Cycled Instead of Driving',
    needsDistance: true,
    gramsSavedPerKm: 171,
    flatCo2Kg: 0,
    basePoints: 28,
  },
  {
    type: 'walking',
    label: 'Walked Short Errand',
    needsDistance: true,
    gramsSavedPerKm: 171,
    flatCo2Kg: 0,
    basePoints: 25,
  },
  {
    type: 'clean_cooking',
    label: 'Clean Cooking Exhaust Routine',
    needsDistance: false,
    gramsSavedPerKm: 0,
    flatCo2Kg: 0.15,
    basePoints: 15,
  },
  {
    type: 'indoor_filtration',
    label: 'Sealed Drafts & HEPA Eco Mode',
    needsDistance: false,
    gramsSavedPerKm: 0,
    flatCo2Kg: 0.2,
    basePoints: 15,
  },
];

const COMMUNITY_CHALLENGES = [
  {
    id: 'transit_5',
    title: '5 Low-Emission Commutes',
    goalLabel: 'Log 5 transit, carpool, bike, or walk trips',
    targetCount: 5,
    filter: (a: LoggedImpactActivity) =>
      a.type === 'public_transit' || a.type === 'carpool' || a.type === 'cycling' || a.type === 'walking',
  },
  {
    id: 'co2_10kg',
    title: '10 kg Estimated CO₂ Milestone',
    goalLabel: 'Accumulate 10 kg in estimated transport CO₂ savings',
    targetKg: 10,
  },
  {
    id: 'clean_home_3',
    title: 'Clean Indoor Air Streak',
    goalLabel: 'Log 3 indoor air safety or clean cooking actions',
    targetCount: 3,
    filter: (a: LoggedImpactActivity) =>
      a.type === 'clean_cooking' || a.type === 'indoor_filtration',
  },
];

type BadgeFilter = 'all' | 'unlocked' | 'locked';

interface MilestoneBadge {
  id: string;
  title: string;
  categoryLabel: string;
  req: string;
  dailyTargetLabel: string;
  unlocked: boolean;
  progressCurrent: number;
  progressTarget: number;
  progressUnit: string;
  tone: 'emerald' | 'teal' | 'amber' | 'sky';
  iconKind: 'sprout' | 'flame' | 'commuter' | 'active_air' | 'sanctuary' | 'carbon_week';
}

export function ImpactTrackerView({
  activities,
  onAddActivity,
  onRemoveActivity,
  joinedChallenges,
  onToggleChallenge,
}: ImpactTrackerViewProps) {
  const [selectedType, setSelectedType] = useState<EcoActionType>('public_transit');
  const [distanceKm, setDistanceKm] = useState<string>('10');
  const [notes, setNotes] = useState('');
  const [chartPeriod, setChartPeriod] = useState<'weekly' | 'monthly'>('weekly');
  const [badgeFilter, setBadgeFilter] = useState<BadgeFilter>('all');
  const shouldReduceMotion = useReducedMotion();

  const spec = ACTION_OPTIONS.find((o) => o.type === selectedType) ?? ACTION_OPTIONS[0];
  const parsedDistance = spec.needsDistance ? Math.max(0.5, Number(distanceKm) || 0) : 0;
  const previewCo2Kg = spec.needsDistance
    ? Number(((spec.gramsSavedPerKm * parsedDistance) / 1000).toFixed(2))
    : spec.flatCo2Kg;
  const previewPoints = spec.needsDistance
    ? Math.max(spec.basePoints, Math.round(previewCo2Kg * 25))
    : spec.basePoints;

  function handleRecord(e: React.FormEvent) {
    e.preventDefault();
    if (spec.needsDistance && (!Number.isFinite(parsedDistance) || parsedDistance <= 0)) return;
    onAddActivity({
      type: spec.type,
      label: spec.needsDistance ? `${spec.label} (${parsedDistance} km)` : spec.label,
      distanceKm: parsedDistance,
      estimatedCo2SavedKg: previewCo2Kg,
      points: previewPoints,
      notes: notes.trim() || undefined,
    });
    setNotes('');
  }

  const totalCo2Kg = activities.reduce((sum, a) => sum + a.estimatedCo2SavedKg, 0);
  const totalPoints = activities.reduce((sum, a) => sum + a.points, 0);
  const transitAndCarpoolCount = activities.filter(
    (a) => a.type === 'public_transit' || a.type === 'carpool'
  ).length;

  const dailyStats = useMemo(() => computeDailyMetrics(activities), [activities]);

  const badges: MilestoneBadge[] = [
    {
      id: 'first_clean_step',
      title: 'First Clean Step',
      categoryLabel: 'Daily Kickoff',
      req: 'Log at least 1 eco-friendly activity to establish your daily baseline.',
      dailyTargetLabel: 'Target: 1 logged action',
      unlocked: activities.length >= 1,
      progressCurrent: Math.min(1, activities.length),
      progressTarget: 1,
      progressUnit: 'action',
      tone: 'emerald',
      iconKind: 'sprout',
    },
    {
      id: 'daily_co2_target',
      title: 'Daily Target Achiever',
      categoryLabel: 'Daily CO₂ Goal',
      req: 'Save at least 1.5 kg CO₂ in a single day through low-emission choices.',
      dailyTargetLabel: 'Daily target: 1.5 kg CO₂ / day',
      unlocked: dailyStats.maxDailyCo2Kg >= 1.5,
      progressCurrent: Number(Math.min(1.5, dailyStats.todayCo2Kg > 0 ? dailyStats.todayCo2Kg : dailyStats.maxDailyCo2Kg).toFixed(2)),
      progressTarget: 1.5,
      progressUnit: 'kg',
      tone: 'amber',
      iconKind: 'flame',
    },
    {
      id: 'green_commuter',
      title: 'Green Commuter',
      categoryLabel: 'Mobility Milestone',
      req: 'Complete 3 low-emission commutes (metro, bus, carpool, cycle, or walk).',
      dailyTargetLabel: 'Milestone: 3 green trips',
      unlocked: dailyStats.greenCommuteCount >= 3,
      progressCurrent: Math.min(3, dailyStats.greenCommuteCount),
      progressTarget: 3,
      progressUnit: 'trips',
      tone: 'teal',
      iconKind: 'commuter',
    },
    {
      id: 'active_air_champion',
      title: 'Active Air Champion',
      categoryLabel: 'Zero-Tailpipe',
      req: 'Walk or cycle 5.0 km in a day (or 10.0 km total) instead of driving.',
      dailyTargetLabel: 'Daily target: 5.0 km active travel',
      unlocked: dailyStats.maxDailyActiveKm >= 5 || dailyStats.totalActiveKm >= 10,
      progressCurrent: Number(
        Math.min(5, Math.max(dailyStats.todayActiveKm, dailyStats.maxDailyActiveKm)).toFixed(1)
      ),
      progressTarget: 5,
      progressUnit: 'km',
      tone: 'sky',
      iconKind: 'active_air',
    },
    {
      id: 'indoor_sanctuary',
      title: 'Indoor Sanctuary Keeper',
      categoryLabel: 'Home Air Safety',
      req: 'Log indoor HEPA or clean-cooking routines across 2 separate days.',
      dailyTargetLabel: 'Target: 2 clean-home days',
      unlocked: dailyStats.indoorCleanDays >= 2,
      progressCurrent: Math.min(2, dailyStats.indoorCleanDays),
      progressTarget: 2,
      progressUnit: 'days',
      tone: 'teal',
      iconKind: 'sanctuary',
    },
    {
      id: 'carbon_neutral_week',
      title: 'Carbon Neutral Week',
      categoryLabel: '7-Day Mastery',
      req: 'Meet daily eco-actions on 5 of the last 7 days or save 10.0 kg CO₂ in a week.',
      dailyTargetLabel: 'Weekly goal: 5 active days or 10 kg CO₂',
      unlocked: dailyStats.activeDaysLast7 >= 5 || dailyStats.co2Last7Days >= 10,
      progressCurrent: Math.min(5, dailyStats.activeDaysLast7),
      progressTarget: 5,
      progressUnit: 'days',
      tone: 'emerald',
      iconKind: 'carbon_week',
    },
  ];

  const unlockedCount = badges.filter((b) => b.unlocked).length;
  const visibleBadges = badges.filter((b) => {
    if (badgeFilter === 'unlocked') return b.unlocked;
    if (badgeFilter === 'locked') return !b.unlocked;
    return true;
  });

  const dailyTargetPct = Math.min(100, Math.round((dailyStats.todayCo2Kg / 1.5) * 100));

  const chartData = buildChartSeries(activities, chartPeriod);

  return (
    <div className="space-y-6">
      {/* Header & Summary KPIs */}
      <div className="glass-surface rounded-2xl p-6 space-y-5">
        <div>
          <h2 className="text-2xl font-bold text-[#F2F7F4]">Environmental Impact Tracker</h2>
          <p className="text-xs text-slate-400 mt-1">
            Track your real recorded eco-actions separately from estimated CO₂ reductions calculated with transparent transport factors.
          </p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <StatTile
            label="User-Logged Actions"
            value={`${activities.length}`}
            sub="Measured by you"
          />
          <StatTile
            label="Carpool & Transit Trips"
            value={`${transitAndCarpoolCount}`}
            sub="Measured count"
          />
          <StatTile
            label="Est. CO₂ Saved"
            value={`${totalCo2Kg.toFixed(2)} kg`}
            sub="Estimated vs Solo Car"
            accent="text-emerald-400"
          />
          <StatTile
            label="Eco Points"
            value={`${totalPoints}`}
            sub="From logged entries"
            accent="text-teal-300"
          />
        </div>

        <p className="text-[11px] text-slate-400 leading-relaxed pt-2 border-t border-white/8">
          <strong className="text-slate-300">Measured vs. Estimated:</strong> Action counts and distances are recorded directly by you. CO₂ reductions are <strong>planning estimates</strong> (approximate DEFRA/IPCC fleet averages: ~171 g CO₂/km Solo Car baseline vs. 49 g/km Transit, 68 g/km Carpool, 0 g/km Cycling/Walking, and 0.15–0.20 kg for indoor air actions)—not measured tailpipe telemetry.
        </p>
      </div>

      {/* Record Form + Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <form onSubmit={handleRecord} className="lg:col-span-5 glass-surface rounded-2xl p-6 space-y-4">
          <h3 className="text-lg font-semibold text-[#ECF3EF]">Record Eco-Friendly Activity</h3>

          <label className="block space-y-1">
            <span className="text-xs text-slate-400 block">Action Type</span>
            <select
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value as EcoActionType)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#08120E] border border-white/10 text-sm text-[#ECF3EF] focus:outline-none focus:border-emerald-500/60"
            >
              {ACTION_OPTIONS.map((opt) => (
                <option key={opt.type} value={opt.type}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          {spec.needsDistance && (
            <label className="block space-y-1">
              <span className="text-xs text-slate-400 block">Trip Distance (km)</span>
              <input
                type="number"
                min={0.5}
                max={500}
                step={0.5}
                value={distanceKm}
                onChange={(e) => setDistanceKm(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#08120E] border border-white/10 text-sm font-mono tabular-nums text-[#ECF3EF] focus:outline-none focus:border-emerald-500/60"
              />
            </label>
          )}

          <label className="block space-y-1">
            <span className="text-xs text-slate-400 block">Optional Note</span>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Metro instead of cab to office"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#08120E] border border-white/10 text-sm text-[#ECF3EF] placeholder:text-slate-500 focus:outline-none focus:border-emerald-500/60"
            />
          </label>

          <div className="rounded-xl bg-white/4 border border-white/8 p-3.5 flex items-center justify-between text-xs">
            <div>
              <div className="text-slate-400">Estimated Reduction</div>
              <div className="font-mono tabular-nums text-emerald-400 font-semibold text-sm mt-0.5">
                ~{previewCo2Kg.toFixed(2)} kg CO₂
              </div>
            </div>
            <div className="text-right">
              <div className="text-slate-400">Eco Points</div>
              <div className="font-mono tabular-nums text-teal-300 font-semibold text-sm mt-0.5">
                +{previewPoints} pts
              </div>
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#06120D] font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Record Activity</span>
          </button>
        </form>

        {/* Weekly / Monthly Chart */}
        <div className="lg:col-span-7 glass-surface rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-semibold text-[#ECF3EF] flex items-center gap-2">
                <Calendar className="w-4 h-4 text-emerald-400" />
                <span>Estimated CO₂ Savings Over Time</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Aggregated strictly from your recorded activities
              </p>
            </div>

            <div className="flex items-center gap-1 bg-[#08120E] p-1 rounded-xl border border-white/8">
              <button
                type="button"
                onClick={() => setChartPeriod('weekly')}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                  chartPeriod === 'weekly' ? 'bg-emerald-500 text-[#06120D]' : 'text-slate-300'
                }`}
              >
                Weekly (7 Days)
              </button>
              <button
                type="button"
                onClick={() => setChartPeriod('monthly')}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                  chartPeriod === 'monthly' ? 'bg-emerald-500 text-[#06120D]' : 'text-slate-300'
                }`}
              >
                Monthly (4 Weeks)
              </button>
            </div>
          </div>

          {activities.length === 0 ? (
            <div className="h-60 flex flex-col items-center justify-center text-center rounded-xl border border-white/8 p-6 space-y-2">
              <Leaf className="w-7 h-7 text-emerald-400/70" />
              <div className="text-sm font-medium text-slate-200">No activities recorded yet</div>
              <p className="text-xs text-slate-400 max-w-sm">
                Log a public transit trip, carpool ride, cycle commute, or indoor safety action on the left to populate your weekly and monthly trend charts.
              </p>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height={256} minWidth={0}>
                <BarChart data={chartData} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="label" stroke="#94A39B" fontSize={11} tickLine={false} />
                  <YAxis stroke="#94A39B" fontSize={11} tickLine={false} unit=" kg" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0C1813',
                      borderColor: 'rgba(255,255,255,0.12)',
                      borderRadius: '10px',
                      fontSize: '12px',
                      color: '#ECF3EF',
                    }}
                  />
                  <Bar
                    dataKey="co2Kg"
                    name="Est. CO₂ Saved (kg)"
                    fill="#10B981"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Visual Milestone Badges Section */}
      <section className="glass-surface rounded-2xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h3 className="text-lg font-semibold text-[#ECF3EF] flex items-center gap-2">
              <Award className="w-4 h-4 text-emerald-400" />
              <span>Badges</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Unlock milestone emblems automatically when your daily activities meet clean-air and carbon targets
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="text-xs text-slate-300 font-mono tabular-nums">
              <span className="text-emerald-400 font-semibold">{unlockedCount}</span> / {badges.length} Unlocked
              <span className="mx-2 text-slate-600" aria-hidden="true">·</span>
              <span>{dailyStats.activeDaysLast7} / 7 Active Days</span>
            </div>

            <div
              role="group"
              aria-label="Filter milestone badges"
              className="flex items-center gap-1 bg-[#08120E] p-1 rounded-xl border border-white/8"
            >
              {(['all', 'unlocked', 'locked'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setBadgeFilter(tab)}
                  className={`px-3 py-1 rounded-lg text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 ${
                    badgeFilter === tab
                      ? 'bg-emerald-500 text-[#06120D]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {tab === 'all' ? 'All Badges' : tab === 'unlocked' ? 'Unlocked' : 'In Progress'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Daily Target Progress Strip */}
        <div className="rounded-xl bg-[#08120E]/80 border border-white/8 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="text-xs font-medium text-[#ECF3EF]">
              Today&rsquo;s Daily Carbon Target
            </div>
            <div className="text-xs text-slate-400">
              {dailyStats.todayCo2Kg >= 1.5
                ? 'Daily 1.5 kg CO₂ target met — great consistency today.'
                : `Save ${(1.5 - dailyStats.todayCo2Kg).toFixed(2)} kg more CO₂ today to reach your daily target.`}
            </div>
          </div>
          <div className="sm:w-72 shrink-0 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-mono tabular-nums">
              <span className={dailyStats.todayCo2Kg >= 1.5 ? 'text-emerald-400' : 'text-slate-300'}>
                {dailyStats.todayCo2Kg.toFixed(2)} / 1.50 kg CO₂
              </span>
              <span className="text-slate-400">{dailyTargetPct}%</span>
            </div>
            <div className="h-2 w-full rounded-full bg-white/8 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-300"
                style={{ width: `${dailyTargetPct}%` }}
              />
            </div>
          </div>
        </div>

        {visibleBadges.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleBadges.map((badge) => {
              const pct = Math.min(100, Math.round((badge.progressCurrent / badge.progressTarget) * 100));
              return (
                <motion.div
                  key={`${badge.id}-${badge.unlocked ? 'open' : 'locked'}`}
                  initial={shouldReduceMotion ? false : { opacity: 0.85, scale: 0.985 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={
                    shouldReduceMotion
                      ? { duration: 0 }
                      : { duration: 0.22, ease: [0.16, 1, 0.3, 1] }
                  }
                  className={`rounded-xl border p-4 flex flex-col justify-between gap-4 transition-colors ${
                    badge.unlocked
                      ? 'bg-gradient-to-br from-emerald-950/45 via-[#0B1A14] to-teal-950/30 border-emerald-500/40'
                      : 'bg-white/3 border-white/8'
                  }`}
                >
                  <div className="flex items-start gap-3.5">
                    <BadgeMedallion
                      kind={badge.iconKind}
                      tone={badge.tone}
                      unlocked={badge.unlocked}
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-slate-400 truncate">{badge.categoryLabel}</span>
                        {badge.unlocked ? (
                          <span className="inline-flex items-center gap-1 text-emerald-400 font-medium shrink-0">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Unlocked</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-slate-500 shrink-0">
                            <Lock className="w-3 h-3" />
                            <span>Locked</span>
                          </span>
                        )}
                      </div>
                      <h4 className={`text-sm font-semibold ${badge.unlocked ? 'text-[#F2F7F4]' : 'text-slate-300'}`}>
                        {badge.title}
                      </h4>
                      <p className="text-xs text-slate-400 leading-relaxed">{badge.req}</p>
                    </div>
                  </div>

                  <div className="space-y-1.5 pt-2 border-t border-white/8">
                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                      <span className="text-slate-400">{badge.dailyTargetLabel}</span>
                      <span className={badge.unlocked ? 'text-emerald-400 font-medium' : 'text-slate-300'}>
                        {badge.progressCurrent} / {badge.progressTarget} {badge.progressUnit}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-white/8 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          badge.unlocked ? 'bg-emerald-400' : 'bg-teal-500/60'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-xl border border-white/8 p-6 text-center text-xs text-slate-400">
            {badgeFilter === 'unlocked'
              ? 'No badges unlocked yet — record an eco-friendly activity above to unlock your first milestone emblem.'
              : 'Every milestone badge has been unlocked.'}
          </div>
        )}
      </section>

      {/* Community Clean-Air Challenges */}
      <div className="glass-surface rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-semibold text-[#ECF3EF] flex items-center gap-2">
            <Target className="w-4 h-4 text-teal-400" />
            <span>Community Clean-Air Challenges</span>
          </h3>
          <span className="text-xs text-slate-400 font-mono tabular-nums">
            {joinedChallenges.length} joined
          </span>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {COMMUNITY_CHALLENGES.map((ch) => {
            const joined = joinedChallenges.includes(ch.id);
            const currentVal = ch.targetKg
              ? totalCo2Kg
              : ch.filter
              ? activities.filter(ch.filter).length
              : 0;
            const target = ch.targetKg ?? ch.targetCount ?? 1;
            const pct = Math.min(100, Math.round((currentVal / target) * 100));

            return (
              <div key={ch.id} className="rounded-xl bg-white/4 border border-white/8 p-4 flex flex-col justify-between gap-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-[#ECF3EF]">{ch.title}</div>
                    <div className="text-xs text-slate-400 mt-0.5">{ch.goalLabel}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleChallenge(ch.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                      joined
                        ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-200'
                        : 'bg-white/8 hover:bg-white/14 text-slate-200'
                    }`}
                  >
                    {joined ? 'Joined' : 'Join'}
                  </button>
                </div>
                <div className="space-y-1.5">
                  <div className="h-1.5 w-full rounded-full bg-white/8 overflow-hidden">
                    <div
                      className="h-full bg-emerald-400 transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-400">
                    Progress: {ch.targetKg ? `${currentVal.toFixed(1)} / ${target} kg` : `${currentVal} / ${target} actions`} ({pct}%)
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Activity Log */}
      {activities.length > 0 && (
        <div className="glass-surface rounded-2xl p-6 space-y-3">
          <h3 className="text-base font-semibold text-[#ECF3EF]">Recent Logged Activities</h3>
          <div className="divide-y divide-white/8">
            {activities.slice(0, 12).map((act) => (
              <div key={act.id} className="py-3 flex items-center justify-between gap-4 text-xs">
                <div className="min-w-0">
                  <div className="font-medium text-[#ECF3EF] truncate">{act.label}</div>
                  <div className="text-slate-400 mt-0.5">
                    {new Date(act.timestamp).toLocaleString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      hour: 'numeric',
                      minute: '2-digit',
                    })}
                    {act.notes ? ` · ${act.notes}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <span className="font-mono tabular-nums text-emerald-400">
                    ~{act.estimatedCo2SavedKg.toFixed(2)} kg CO₂
                  </span>
                  <span className="font-mono tabular-nums text-teal-300">+{act.points} pts</span>
                  <button
                    type="button"
                    onClick={() => onRemoveActivity(act.id)}
                    aria-label="Remove activity"
                    className="text-slate-500 hover:text-rose-400 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function StatTile({
  label,
  value,
  sub,
  accent = 'text-[#F2F7F4]',
}: {
  label: string;
  value: string;
  sub: string;
  accent?: string;
}) {
  return (
    <div className="rounded-xl bg-white/4 border border-white/8 p-4">
      <div className="text-xs text-slate-400">{label}</div>
      <div className={`text-2xl font-bold font-mono tabular-nums mt-1 ${accent}`}>{value}</div>
      <div className="text-[11px] text-slate-500 mt-0.5">{sub}</div>
    </div>
  );
}

function buildChartSeries(
  activities: LoggedImpactActivity[],
  period: 'weekly' | 'monthly'
): Array<{ label: string; co2Kg: number }> {
  const now = new Date();
  if (period === 'weekly') {
    const days: Array<{ key: string; label: string; co2Kg: number }> = [];
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(now.getTime() - i * 86400 * 1000);
      days.push({
        key: toLocalDateKey(d),
        label: d.toLocaleDateString('en-US', { weekday: 'short' }),
        co2Kg: 0,
      });
    }
    for (const act of activities) {
      const parsed = new Date(act.timestamp);
      const k = Number.isNaN(parsed.getTime()) ? act.timestamp.slice(0, 10) : toLocalDateKey(parsed);
      const match = days.find((d) => d.key === k);
      if (match) match.co2Kg = Number((match.co2Kg + act.estimatedCo2SavedKg).toFixed(2));
    }
    return days.map(({ label, co2Kg }) => ({ label, co2Kg }));
  }

  // Monthly: last 4 7-day buckets
  const buckets = [
    { label: '3 wks ago', co2Kg: 0 },
    { label: '2 wks ago', co2Kg: 0 },
    { label: 'Last week', co2Kg: 0 },
    { label: 'This week', co2Kg: 0 },
  ];
  for (const act of activities) {
    const ageDays = (now.getTime() - Date.parse(act.timestamp)) / (86400 * 1000);
    if (ageDays >= 0 && ageDays < 28) {
      const idx = 3 - Math.min(3, Math.floor(ageDays / 7));
      buckets[idx].co2Kg = Number((buckets[idx].co2Kg + act.estimatedCo2SavedKg).toFixed(2));
    }
  }
  return buckets;
}

function toLocalDateKey(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function computeDailyMetrics(activities: LoggedImpactActivity[]) {
  const now = new Date();
  const todayKey = toLocalDateKey(now);
  const last7Keys = new Set<string>();
  for (let i = 0; i < 7; i += 1) {
    last7Keys.add(toLocalDateKey(new Date(now.getTime() - i * 86400 * 1000)));
  }

  const co2ByDay = new Map<string, number>();
  const activeKmByDay = new Map<string, number>();
  const indoorDays = new Set<string>();
  const activeDaysLast7Set = new Set<string>();

  let greenCommuteCount = 0;
  let totalActiveKm = 0;
  let co2Last7Days = 0;

  for (const act of activities) {
    const parsed = new Date(act.timestamp);
    const dayKey = Number.isNaN(parsed.getTime()) ? act.timestamp.slice(0, 10) : toLocalDateKey(parsed);

    co2ByDay.set(dayKey, (co2ByDay.get(dayKey) ?? 0) + act.estimatedCo2SavedKg);

    if (
      act.type === 'public_transit' ||
      act.type === 'carpool' ||
      act.type === 'cycling' ||
      act.type === 'walking'
    ) {
      greenCommuteCount += 1;
    }

    if (act.type === 'cycling' || act.type === 'walking') {
      totalActiveKm += act.distanceKm;
      activeKmByDay.set(dayKey, (activeKmByDay.get(dayKey) ?? 0) + act.distanceKm);
    }

    if (act.type === 'indoor_filtration' || act.type === 'clean_cooking') {
      indoorDays.add(dayKey);
    }

    if (last7Keys.has(dayKey)) {
      activeDaysLast7Set.add(dayKey);
      co2Last7Days += act.estimatedCo2SavedKg;
    }
  }

  const maxDailyCo2Kg =
    co2ByDay.size > 0 ? Math.max(...Array.from(co2ByDay.values())) : 0;
  const maxDailyActiveKm =
    activeKmByDay.size > 0 ? Math.max(...Array.from(activeKmByDay.values())) : 0;

  return {
    todayCo2Kg: co2ByDay.get(todayKey) ?? 0,
    todayActiveKm: activeKmByDay.get(todayKey) ?? 0,
    maxDailyCo2Kg,
    maxDailyActiveKm,
    totalActiveKm,
    greenCommuteCount,
    indoorCleanDays: indoorDays.size,
    activeDaysLast7: activeDaysLast7Set.size,
    co2Last7Days,
  };
}

function BadgeMedallion({
  kind,
  tone,
  unlocked,
}: {
  kind: MilestoneBadge['iconKind'];
  tone: MilestoneBadge['tone'];
  unlocked: boolean;
}) {
  const palette = unlocked
    ? tone === 'amber'
      ? {
          ring: 'stroke-amber-400/80',
          bg: 'bg-amber-500/15 border-amber-400/45',
          icon: 'text-amber-300',
        }
      : tone === 'teal'
      ? {
          ring: 'stroke-teal-400/80',
          bg: 'bg-teal-500/15 border-teal-400/45',
          icon: 'text-teal-300',
        }
      : tone === 'sky'
      ? {
          ring: 'stroke-sky-400/80',
          bg: 'bg-sky-500/15 border-sky-400/45',
          icon: 'text-sky-300',
        }
      : {
          ring: 'stroke-emerald-400/85',
          bg: 'bg-emerald-500/15 border-emerald-400/50',
          icon: 'text-emerald-300',
        }
    : {
        ring: 'stroke-slate-600/60',
        bg: 'bg-white/4 border-white/10',
        icon: 'text-slate-500',
      };

  const renderGlyph = () => {
    const cls = `w-6 h-6 ${palette.icon}`;
    switch (kind) {
      case 'sprout':
        return <Sprout className={cls} />;
      case 'flame':
        return <Flame className={cls} />;
      case 'commuter':
        return <Bike className={cls} />;
      case 'active_air':
        return <Wind className={cls} />;
      case 'sanctuary':
        return <ShieldCheck className={cls} />;
      case 'carbon_week':
        return <Globe className={cls} />;
    }
  };

  return (
    <div
      className={`relative w-14 h-14 rounded-2xl border flex items-center justify-center shrink-0 ${palette.bg}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 56 56"
        className="absolute inset-0 w-full h-full pointer-events-none"
        fill="none"
      >
        <circle
          cx="28"
          cy="28"
          r="23"
          strokeWidth="1.5"
          strokeDasharray={unlocked ? 'none' : '3 3'}
          className={palette.ring}
        />
      </svg>
      {renderGlyph()}
    </div>
  );
}
