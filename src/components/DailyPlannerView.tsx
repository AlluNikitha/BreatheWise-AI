import {
  AlertTriangle,
  Bike,
  CheckCircle2,
  Clock,
  GraduationCap,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { fetchDailyPlanApi } from '../services/apiClient';
import type {
  AgeGroup,
  BudgetTier,
  CommuteType,
  DailyPlanResult,
  EnvironmentalSnapshot,
  HomeType,
  PurifierAvailability,
  UserProfile,
} from '../types/breathewise';

interface DailyPlannerViewProps {
  env: EnvironmentalSnapshot | null;
  profile: UserProfile;
  onSaveProfile: (updated: UserProfile) => void;
  isDemoMode: boolean;
  onEnableDemoMode: () => void;
  onExitDemoMode: () => void;
}

const DEMO_PERSONAS: Array<{
  id: 'child_family' | 'motorcycle_employee';
  label: string;
  subtitle: string;
  patch: Partial<UserProfile>;
}> = [
  {
    id: 'child_family',
    label: 'School-Going Child (Family)',
    subtitle: 'Grade 6 · School bus · 2 kids, 2 adults, 1 senior · 1 HEPA purifier · Moderate budget',
    patch: {
      name: 'Aarav',
      city: 'New Delhi',
      latitude: 28.6139,
      longitude: 77.209,
      ageGroup: 'child_teen',
      occupation: 'Grade 6 School Student',
      commuteType: 'public_transit',
      exerciseRoutine: 'Afternoon school sports & evening outdoor play',
      householdChildren: 2,
      householdAdults: 2,
      householdElderly: 1,
      hasRespiratorySensitivity: true,
      respiratoryNotes: 'Mild winter dust/smog airway sensitivity',
      homeType: 'apartment',
      purifierAvailability: 'single_room_hepa',
      budget: 'moderate',
      onboardingCompleted: true,
    },
  },
  {
    id: 'motorcycle_employee',
    label: 'Office Employee (Motorcycle Commuter)',
    subtitle: 'Young adult · Two-wheeler commute · 6:30 AM road jog · No purifier · Low/DIY budget',
    patch: {
      name: 'Rohan',
      city: 'New Delhi',
      latitude: 28.6139,
      longitude: 77.209,
      ageGroup: 'young_adult',
      occupation: 'Operations Executive (Office & Field)',
      commuteType: 'two_wheeler',
      exerciseRoutine: '6:30 AM outdoor road run (5 km)',
      householdChildren: 0,
      householdAdults: 2,
      householdElderly: 0,
      hasRespiratorySensitivity: false,
      respiratoryNotes: '',
      homeType: 'shared_studio',
      purifierAvailability: 'none',
      budget: 'low',
      onboardingCompleted: true,
    },
  },
];

export function DailyPlannerView({
  env,
  profile,
  onSaveProfile,
  isDemoMode,
  onEnableDemoMode,
  onExitDemoMode,
}: DailyPlannerViewProps) {
  const [form, setForm] = useState<UserProfile>(profile);
  const [savedNotice, setSavedNotice] = useState(false);
  const [plan, setPlan] = useState<DailyPlanResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activePresetId, setActivePresetId] = useState<string | null>(null);

  useEffect(() => {
    setForm(profile);
  }, [profile]);

  function updateField<K extends keyof UserProfile>(key: K, value: UserProfile[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setSavedNotice(false);
    setActivePresetId(null);
  }

  async function runPlanGeneration(targetProfile: UserProfile) {
    if (!env) {
      setError('Environmental data is still loading. Please wait a moment and try again.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const result = await fetchDailyPlanApi(env, targetProfile);
      setPlan(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate daily plan.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveAndGenerate(e: React.FormEvent) {
    e.preventDefault();
    const completedProfile: UserProfile = {
      ...form,
      city: form.city.trim() || env?.location.name || 'My City',
      onboardingCompleted: true,
    };
    onSaveProfile(completedProfile);
    setSavedNotice(true);
    await runPlanGeneration(completedProfile);
  }

  async function handleApplyDemoPersona(persona: (typeof DEMO_PERSONAS)[number]) {
    const nextProfile: UserProfile = {
      ...form,
      ...persona.patch,
      city: env && !isDemoMode ? env.location.name : persona.patch.city || 'New Delhi',
    };
    setForm(nextProfile);
    setActivePresetId(persona.id);
    setSavedNotice(true);
    onSaveProfile(nextProfile);
    await runPlanGeneration(nextProfile);
  }

  async function handleRegenerate() {
    await runPlanGeneration({ ...form, onboardingCompleted: true });
  }

  return (
    <div className="space-y-6">
      <div className="glass-surface rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold text-[#F2F7F4]">
              Personalized Daily Planner
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Household onboarding &amp; Gemini 4 deep-reasoning routine tailored to live air quality, weather, and family needs
            </p>
          </div>
          {env && (
            <div className="text-xs text-slate-300 font-mono tabular-nums shrink-0">
              {env.isDemo ? 'DEMO DATA · ' : ''}
              {env.location.name} · US AQI {env.current.usAqi ?? 'N/A'} ·{' '}
              {env.current.temperature !== null ? `${env.current.temperature}°C` : 'N/A'}
            </div>
          )}
        </div>

        {/* Delhi Winter-Smog Comparison & Two-Persona Switcher */}
        <div className="rounded-xl bg-[#08120E]/85 border border-white/8 p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-[#ECF3EF]">
                Compare Two Household Profiles Under Identical Pollution
              </div>
              <div className="text-xs text-slate-400 mt-0.5">
                Switch between a school-going child&rsquo;s family and a motorcycle commuter to see how Gemini adapts Morning, Afternoon, and Evening guidance.
              </div>
            </div>
            <button
              type="button"
              onClick={() => (isDemoMode ? onExitDemoMode() : onEnableDemoMode())}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                isDemoMode
                  ? 'bg-amber-500/20 border-amber-500/40 text-amber-200 hover:bg-amber-500/30'
                  : 'bg-white/6 border-white/12 text-slate-200 hover:bg-white/12'
              }`}
            >
              {isDemoMode
                ? 'Using Delhi Smog Demo (Switch to Live)'
                : 'Load Delhi Winter-Smog Demo (US AQI 184)'}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {DEMO_PERSONAS.map((persona) => {
              const Icon = persona.id === 'child_family' ? GraduationCap : Bike;
              const selected = activePresetId === persona.id;
              return (
                <button
                  key={persona.id}
                  type="button"
                  onClick={() => handleApplyDemoPersona(persona)}
                  disabled={loading}
                  className={`text-left rounded-xl border p-3.5 flex items-start gap-3 transition-colors disabled:opacity-60 ${
                    selected
                      ? 'bg-emerald-950/45 border-emerald-500/45'
                      : 'bg-white/4 hover:bg-white/8 border-white/8'
                  }`}
                >
                  <Icon className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#F2F7F4]">{persona.label}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                      {persona.subtitle}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="text-[11px] text-slate-400 leading-relaxed pt-1 border-t border-white/8">
            <strong className="text-slate-300">Why routines differ under identical smog:</strong>{' '}
            The school-going child profile prioritizes enclosed school transit, cancelling outdoor recess above 150 AQI, and protecting an elderly family member in a HEPA-filtered bedroom; the motorcycle commuter profile targets open-traffic PM2.5/NO₂ tailpipe exposure (N95 seal or metro swap), replaces the 6:30 AM road run during morning inversion, and uses low-cost DIY MERV-13/draft-sealing steps.
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Onboarding & Household Profile Form */}
        <form
          onSubmit={handleSaveAndGenerate}
          className="lg:col-span-5 glass-surface rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-[#ECF3EF]">Household &amp; Routine Profile</h3>
            {savedNotice && <span className="text-xs text-emerald-400">Saved locally</span>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Field label="Your Name">
              <input
                type="text"
                value={form.name}
                onChange={(e) => updateField('name', e.target.value)}
                placeholder="e.g., Ananya"
                className={inputCls}
              />
            </Field>
            <Field label="City / Area">
              <input
                type="text"
                value={form.city}
                onChange={(e) => updateField('city', e.target.value)}
                placeholder={env?.location.name || 'Hyderabad'}
                className={inputCls}
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Field label="Age Group">
              <select
                value={form.ageGroup}
                onChange={(e) => updateField('ageGroup', e.target.value as AgeGroup)}
                className={inputCls}
              >
                <option value="child_teen">Child / Teen (&lt;18)</option>
                <option value="young_adult">Young Adult (18–34)</option>
                <option value="adult">Adult (35–59)</option>
                <option value="senior">Senior (60+)</option>
              </select>
            </Field>

            <Field label="Occupation">
              <input
                type="text"
                value={form.occupation}
                onChange={(e) => updateField('occupation', e.target.value)}
                placeholder="e.g., Teacher, Engineer, Student"
                className={inputCls}
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Field label="Daily Commute Type">
              <select
                value={form.commuteType}
                onChange={(e) => updateField('commuteType', e.target.value as CommuteType)}
                className={inputCls}
              >
                <option value="public_transit">Public Transit (Bus / Metro)</option>
                <option value="carpool">Carpool</option>
                <option value="solo_car">Solo Car</option>
                <option value="two_wheeler">Two-Wheeler / Bike</option>
                <option value="cycling">Cycling</option>
                <option value="walking">Walking</option>
                <option value="remote">Work / Study from Home</option>
              </select>
            </Field>

            <Field label="Exercise Routine">
              <input
                type="text"
                value={form.exerciseRoutine}
                onChange={(e) => updateField('exerciseRoutine', e.target.value)}
                placeholder="e.g., 6 AM outdoor jog, yoga"
                className={inputCls}
              />
            </Field>
          </div>

          <div className="pt-1 border-t border-white/8 space-y-2.5">
            <div className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-emerald-400" />
              <span>Household Members</span>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <Field label="Children">
                <input
                  type="number"
                  min={0}
                  max={12}
                  value={form.householdChildren}
                  onChange={(e) => updateField('householdChildren', Math.max(0, Number(e.target.value)))}
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </Field>
              <Field label="Adults">
                <input
                  type="number"
                  min={0}
                  max={15}
                  value={form.householdAdults}
                  onChange={(e) => updateField('householdAdults', Math.max(0, Number(e.target.value)))}
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </Field>
              <Field label="Elderly">
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={form.householdElderly}
                  onChange={(e) => updateField('householdElderly', Math.max(0, Number(e.target.value)))}
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </Field>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="Home Type">
              <select
                value={form.homeType}
                onChange={(e) => updateField('homeType', e.target.value as HomeType)}
                className={inputCls}
              >
                <option value="apartment">Apartment</option>
                <option value="independent_house">Independent House</option>
                <option value="high_rise">High-Rise</option>
                <option value="shared_studio">Studio / Shared</option>
              </select>
            </Field>

            <Field label="Air Purifier">
              <select
                value={form.purifierAvailability}
                onChange={(e) =>
                  updateField('purifierAvailability', e.target.value as PurifierAvailability)
                }
                className={inputCls}
              >
                <option value="none">None yet</option>
                <option value="single_room_hepa">1 Room HEPA</option>
                <option value="multi_room_hepa">Multi-Room HEPA</option>
              </select>
            </Field>

            <Field label="Budget">
              <select
                value={form.budget}
                onChange={(e) => updateField('budget', e.target.value as BudgetTier)}
                className={inputCls}
              >
                <option value="low">Low / DIY</option>
                <option value="moderate">Moderate</option>
                <option value="flexible">Flexible</option>
              </select>
            </Field>
          </div>

          <div className="rounded-xl bg-white/4 border border-white/8 p-3.5 space-y-2.5">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-xs font-medium text-slate-200">
                Respiratory Sensitivity (optional)
              </span>
              <input
                type="checkbox"
                checked={form.hasRespiratorySensitivity}
                onChange={(e) => updateField('hasRespiratorySensitivity', e.target.checked)}
                className="w-4 h-4 accent-emerald-500 rounded"
              />
            </label>
            {form.hasRespiratorySensitivity && (
              <input
                type="text"
                value={form.respiratoryNotes}
                onChange={(e) => updateField('respiratoryNotes', e.target.value)}
                placeholder="Optional note (e.g., mild seasonal asthma, dust allergy)"
                className={inputCls}
              />
            )}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#06120D] font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4" />
            <span>{loading ? 'Thinking through hourly conditions...' : 'Save Profile & Generate Routine'}</span>
          </button>
        </form>

        {/* AI Generated Routine Output */}
        <div className="lg:col-span-7 space-y-4">
          {error && (
            <div className="rounded-2xl border border-amber-500/35 bg-amber-950/30 p-4 text-xs text-amber-200">
              {error}
            </div>
          )}

          {loading && (
            <div className="glass-surface rounded-2xl p-8 space-y-4">
              <div className="h-5 w-48 bg-white/10 rounded animate-pulse" />
              <div className="h-24 bg-white/5 rounded-xl animate-pulse" />
              <div className="h-24 bg-white/5 rounded-xl animate-pulse" />
              <div className="h-24 bg-white/5 rounded-xl animate-pulse" />
            </div>
          )}

          {!loading && !plan && (
            <div className="glass-surface rounded-2xl p-8 text-center space-y-3">
              <Clock className="w-8 h-8 text-emerald-400 mx-auto" />
              <h3 className="text-lg font-semibold text-[#ECF3EF]">
                Ready to build your personalized day
              </h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                Confirm your household details on the left and click &ldquo;Save Profile &amp; Generate Routine&rdquo;. Gemini will examine hourly PM2.5, AQI, wind dispersion, and your family setup to create Morning, Afternoon, and Evening plans with clear reasoning.
              </p>
            </div>
          )}

          {!loading && plan && (
            <div className="space-y-4">
              <div className="glass-surface rounded-2xl p-6 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h3 className="text-lg font-semibold text-[#F2F7F4]">
                    Today&rsquo;s Tailored Strategy
                  </h3>
                  <button
                    type="button"
                    onClick={handleRegenerate}
                    disabled={loading}
                    className="px-3 py-1.5 rounded-lg bg-white/6 hover:bg-white/12 border border-white/10 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap self-start"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Regenerate Plan</span>
                  </button>
                </div>

                <p className="text-sm text-slate-200 leading-relaxed">{plan.summary}</p>

                {plan.keyDataPointsUsed.length > 0 && (
                  <div className="pt-2 border-t border-white/8 text-xs text-slate-400">
                    Grounded in: {plan.keyDataPointsUsed.join(' · ')}
                  </div>
                )}
              </div>

              {plan.routines.map((block) => {
                const PrecautionIcon =
                  block.precautionLevel === 'Low Risk'
                    ? CheckCircle2
                    : block.precautionLevel === 'Moderate Caution'
                    ? AlertTriangle
                    : ShieldAlert;

                const levelColor =
                  block.precautionLevel === 'Low Risk'
                    ? 'text-emerald-400'
                    : block.precautionLevel === 'Moderate Caution'
                    ? 'text-amber-400'
                    : 'text-orange-400';

                return (
                  <div key={block.period} className="glass-surface rounded-2xl p-6 space-y-3.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="text-xs text-emerald-400 font-medium">
                          {block.period} · <span className="font-mono">{block.timeWindow}</span>
                        </div>
                        <h4 className="text-lg font-semibold text-[#F2F7F4] mt-0.5">
                          {block.headline}
                        </h4>
                      </div>
                      <div className={`inline-flex items-center gap-1.5 text-xs font-semibold ${levelColor} shrink-0`}>
                        <PrecautionIcon className="w-4 h-4" />
                        <span>{block.precautionLevel}</span>
                      </div>
                    </div>

                    <ul className="space-y-1.5 text-sm text-slate-200">
                      {block.actions.map((act, idx) => (
                        <li key={idx} className="flex items-start gap-2.5">
                          <span className="text-emerald-400 font-mono text-xs mt-1">•</span>
                          <span>{act}</span>
                        </li>
                      ))}
                    </ul>

                    <div className="pt-3 border-t border-white/8 space-y-2 text-xs">
                      <p className="text-slate-300 leading-relaxed">
                        <strong className="text-emerald-300">Why this matters:</strong>{' '}
                        {block.whyRecommended}
                      </p>
                      <p className="text-slate-300 leading-relaxed">
                        <strong className="text-teal-300">Household note:</strong>{' '}
                        {block.householdNote}
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1.5">
                        <p className="text-slate-300 leading-relaxed">
                          <strong className="text-emerald-300">Household benefit:</strong>{' '}
                          {block.householdBenefit}
                        </p>
                        <p className="text-slate-300 leading-relaxed">
                          <strong className="text-teal-300">Environmental benefit:</strong>{' '}
                          {block.environmentalBenefit}
                        </p>
                      </div>
                      <p className="text-slate-400 leading-relaxed">
                        <strong className="text-amber-300/90">Limitations &amp; uncertainty:</strong>{' '}
                        {block.limitationNote}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const inputCls =
  'w-full px-3 py-2 rounded-xl bg-[#08120E] border border-white/10 text-sm text-[#ECF3EF] placeholder:text-slate-500 focus:outline-none focus:border-emerald-500/60';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs text-slate-400 block">{label}</span>
      {children}
    </label>
  );
}
