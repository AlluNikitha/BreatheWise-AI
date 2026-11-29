import {
  CheckSquare,
  Flame,
  Home,
  Info,
  ShieldCheck,
  Sparkles,
  Square,
  Wind,
} from 'lucide-react';
import { useState } from 'react';
import { fetchIndoorGuidanceApi } from '../services/apiClient';
import type {
  EnvironmentalSnapshot,
  IndoorGuidanceResult,
  UserProfile,
} from '../types/breathewise';

interface IndoorSafetyViewProps {
  env: EnvironmentalSnapshot | null;
  profile: UserProfile;
  checklist: Record<string, boolean>;
  onToggleChecklist: (id: string) => void;
}

const CHECKLIST_ITEMS = [
  {
    id: 'seal_gaps',
    title: 'Seal exterior door & window gaps',
    detail: 'Use foam weatherstripping or rolled damp towels at door thresholds when outdoor AQI > 120.',
  },
  {
    id: 'range_hood',
    title: 'Run kitchen exhaust fan while cooking',
    detail: 'Turn on the vented hood 5 minutes before frying or gas cooking and keep it on 15 minutes after.',
  },
  {
    id: 'hepa_placement',
    title: 'Place HEPA purifier away from walls & curtains',
    detail: 'Leave at least 30–45 cm clearance on all intake sides for unobstructed room circulation.',
  },
  {
    id: 'no_indoor_smoke',
    title: 'Pause incense, mosquito coils, and candles on smog days',
    detail: 'Indoor combustion can spike bedroom PM2.5 above 200 µg/m³ even with windows shut.',
  },
  {
    id: 'damp_mop',
    title: 'Damp mop instead of dry sweeping',
    detail: 'Dry brooms re-suspend settled particulate dust into breathing height.',
  },
  {
    id: 'filter_check',
    title: 'Inspect pre-filter & HEPA cartridge monthly',
    detail: 'Vacuum the washable mesh pre-filter every 2–3 weeks during high-pollution winter months.',
  },
];

export function IndoorSafetyView({
  env,
  profile,
  checklist,
  onToggleChecklist,
}: IndoorSafetyViewProps) {
  const [roomSqFt, setRoomSqFt] = useState<number>(240);
  const [ceilingFt, setCeilingFt] = useState<number>(9);
  const [guidance, setGuidance] = useState<IndoorGuidanceResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const outdoorAqi = env?.current.usAqi ?? null;
  const outdoorPm25 = env?.current.pm25 ?? null;

  // CADR calculation for 4.5 Air Changes Per Hour (ACH)
  const roomVolumeCuFt = Math.max(100, roomSqFt) * Math.max(7, ceilingFt);
  const targetAch = outdoorAqi !== null && outdoorAqi > 150 ? 5 : 4.5;
  const recommendedCfm = Math.round((roomVolumeCuFt * targetAch) / 60);
  const recommendedM3h = Math.round(recommendedCfm * 1.699);

  const ventilationAdvice = (() => {
    if (outdoorAqi === null) {
      return {
        status: 'Verify Outdoor Conditions First',
        color: 'text-slate-300',
        detail: 'Live outdoor AQI is unavailable. Ventilate briefly only when air smells clear and traffic is low.',
      };
    }
    if (outdoorAqi <= 50) {
      return {
        status: 'Safe for Natural Cross-Ventilation',
        color: 'text-emerald-400',
        detail: `Outdoor US AQI (${Math.round(outdoorAqi)}) is Good. Open opposite windows for 20–30 minutes to flush indoor CO₂.`,
      };
    }
    if (outdoorAqi <= 100) {
      return {
        status: 'Brief Midday Ventilation Only',
        color: 'text-teal-300',
        detail: `Outdoor US AQI is Moderate (${Math.round(outdoorAqi)}). Limit open windows to midday when winds disperse pollutants; avoid rush hours.`,
      };
    }
    return {
      status: 'Keep Windows Sealed & Filter Indoors',
      color: 'text-amber-400',
      detail: `Outdoor US AQI is elevated (${Math.round(outdoorAqi)}${outdoorPm25 !== null ? `, PM2.5 ${outdoorPm25.toFixed(1)} µg/m³` : ''}). Keep exterior windows closed and run mechanical HEPA filtration.`,
    };
  })();

  const completedCount = CHECKLIST_ITEMS.filter((item) => checklist[item.id]).length;

  async function handleGenerateAiPlan() {
    if (!env) {
      setError('Wait for environmental readings before generating AI home guidance.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetchIndoorGuidanceApi(env, profile, roomSqFt);
      setGuidance(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch indoor air guidance.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header Split Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 glass-surface rounded-2xl p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <h2 className="text-2xl font-bold text-[#F2F7F4]">Indoor Air Safety &amp; Filtration</h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Practical ventilation timing, room-sized HEPA CADR calculations, smoke control, and budget-friendly protection for {profile.homeType.replace('_', ' ')} homes.
            </p>
          </div>

          <div className="rounded-xl bg-white/4 border border-white/8 p-4 space-y-1.5">
            <div className="text-xs text-slate-400 flex items-center gap-1.5">
              <Wind className="w-3.5 h-3.5 text-emerald-400" />
              <span>Current Ventilation Verdict</span>
            </div>
            <div className={`text-lg font-semibold ${ventilationAdvice.color}`}>
              {ventilationAdvice.status}
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">{ventilationAdvice.detail}</p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="text-xs text-slate-400">
              Checklist progress:{' '}
              <strong className="font-mono tabular-nums text-emerald-300">
                {completedCount}/{CHECKLIST_ITEMS.length}
              </strong>{' '}
              completed
            </span>
            <button
              type="button"
              onClick={handleGenerateAiPlan}
              disabled={loading}
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#06120D] text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{loading ? 'Tailoring Home Plan...' : 'Generate Gemini Home Guidance'}</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 relative rounded-2xl overflow-hidden border border-white/10 min-h-[220px]">
          {!imgFailed ? (
            <img
              src="/src/assets/images/indoor_purifier_guide_1795884269435.jpg"
              alt="Modern living room with a cylindrical HEPA air purifier near a window"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-emerald-950/70 to-[#0B1712] flex items-center justify-center p-6">
              <Home className="w-10 h-10 text-emerald-400/70" />
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#07100D]/90 via-[#07100D]/20 to-transparent" />
          <div className="absolute bottom-4 left-4 right-4 text-xs text-slate-200">
            <div className="font-semibold text-white">Clean-Air Room Strategy</div>
            <div className="text-slate-300 mt-0.5">
              Prioritize sealing the primary sleeping room first so lungs recover overnight.
            </div>
          </div>
        </div>
      </div>

      {/* Gemini Tailored Output if Generated */}
      {error && (
        <div className="rounded-xl border border-amber-500/35 bg-amber-950/30 p-4 text-xs text-amber-200">
          {error}
        </div>
      )}

      {guidance && (
        <div className="glass-surface rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-lg font-semibold text-[#ECF3EF]">
              AI-Tailored Indoor Plan ({roomSqFt} sq ft · {profile.budget} budget)
            </h3>
            <span className="text-xs font-semibold text-emerald-400">{guidance.ventilationVerdict}</span>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            <strong className="text-[#ECF3EF]">Best Ventilation Window:</strong> {guidance.ventilationWindow}
          </p>
          <p className="text-xs text-slate-300 leading-relaxed">
            <strong className="text-[#ECF3EF]">Purifier Strategy:</strong> {guidance.purifierPlan}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-white/8 text-xs">
            <div className="space-y-1.5">
              <div className="font-semibold text-emerald-300">Cooking &amp; Smoke Prevention</div>
              <ul className="space-y-1 text-slate-300">
                {guidance.cookingAndSmokeTips.map((t, i) => (
                  <li key={i}>• {t}</li>
                ))}
              </ul>
            </div>
            <div className="space-y-1.5">
              <div className="font-semibold text-teal-300">Budget-Friendly Alternatives</div>
              <ul className="space-y-1 text-slate-300">
                {guidance.budgetAlternatives.map((t, i) => (
                  <li key={i}>• {t}</li>
                ))}
              </ul>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-white/8 text-xs">
            <p className="text-slate-300 leading-relaxed">
              <strong className="text-emerald-300">Household Benefit:</strong> {guidance.householdBenefit}
            </p>
            <p className="text-slate-300 leading-relaxed">
              <strong className="text-teal-300">Environmental Benefit:</strong> {guidance.environmentalBenefit}
            </p>
            <p className="text-slate-400 leading-relaxed">
              <strong className="text-amber-300/90">Limitations:</strong> {guidance.limitationNote}
            </p>
          </div>
          <p className="text-xs text-slate-400 pt-2 border-t border-white/8">
            <strong className="text-slate-200">Houseplant Science Note:</strong> {guidance.plantLimitationNote}
          </p>
        </div>
      )}

      {/* Room-Size CADR Calculator + Plant Science Note + Cooking/Budget Guides */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 glass-surface rounded-2xl p-6 space-y-4">
          <div>
            <h3 className="text-lg font-semibold text-[#ECF3EF]">HEPA Purifier Sizing Calculator</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Calculates True HEPA CADR needed for {targetAch} Air Changes per Hour (ACH)
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1 block">
              <span className="text-xs text-slate-400 block">Room Area (sq ft)</span>
              <input
                type="number"
                min={50}
                max={3000}
                value={roomSqFt}
                onChange={(e) => setRoomSqFt(Math.max(50, Number(e.target.value)))}
                className="w-full px-3 py-2 rounded-xl bg-[#08120E] border border-white/10 text-sm font-mono tabular-nums text-[#ECF3EF] focus:outline-none focus:border-emerald-500/60"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-xs text-slate-400 block">Ceiling Height (ft)</span>
              <input
                type="number"
                min={7}
                max={20}
                value={ceilingFt}
                onChange={(e) => setCeilingFt(Math.max(7, Number(e.target.value)))}
                className="w-full px-3 py-2 rounded-xl bg-[#08120E] border border-white/10 text-sm font-mono tabular-nums text-[#ECF3EF] focus:outline-none focus:border-emerald-500/60"
              />
            </label>
          </div>

          <div className="rounded-xl bg-emerald-950/35 border border-emerald-500/25 p-4 grid grid-cols-2 gap-4">
            <div>
              <div className="text-xs text-slate-400">Minimum Smoke CADR</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-emerald-400 mt-1">
                {recommendedCfm} CFM
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Metric Airflow</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-teal-300 mt-1">
                {recommendedM3h} m³/h
              </div>
            </div>
          </div>

          <div className="text-xs text-slate-300 space-y-2 leading-relaxed">
            <p>
              • Look for <strong>True HEPA (H13/H14)</strong> without unrequested ozone ionizers.
            </p>
            <p>
              • Avoid placing units in corners; keep fan on medium-auto overnight rather than max turbo only during the day.
            </p>
          </div>

          {/* Explicit Houseplant Limitation Callout */}
          <div className="rounded-xl bg-white/4 border border-white/10 p-4 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
              <Info className="w-4 h-4 shrink-0" />
              <span>Important Note on Indoor Houseplants</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              While potted plants improve aesthetics and comfort, controlled building-science studies show they <strong>do not meaningfully remove PM2.5 or winter smog gases</strong> at real room scales (you would need hundreds of plants per square meter to match a single small filter). Never rely on houseplants as a substitute for mechanical HEPA or MERV-13 filtration.
            </p>
          </div>
        </div>

        {/* Household Checklist + Cooking & Budget Alternatives */}
        <div className="lg:col-span-7 space-y-5">
          <div className="glass-surface rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-[#ECF3EF] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>Personalized Household Safety Checklist</span>
              </h3>
              <span className="text-xs font-mono tabular-nums text-slate-400">
                {completedCount}/{CHECKLIST_ITEMS.length}
              </span>
            </div>

            <div className="divide-y divide-white/8">
              {CHECKLIST_ITEMS.map((item) => {
                const checked = Boolean(checklist[item.id]);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onToggleChecklist(item.id)}
                    className="w-full text-left py-3 first:pt-1 last:pb-1 flex items-start gap-3 hover:bg-white/3 rounded-lg px-2 transition-colors"
                  >
                    {checked ? (
                      <CheckSquare className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <Square className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <div
                        className={`text-sm font-medium ${
                          checked ? 'text-slate-400 line-through' : 'text-[#ECF3EF]'
                        }`}
                      >
                        {item.title}
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5">{item.detail}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="glass-surface rounded-2xl p-5 space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#ECF3EF]">
                <Flame className="w-4 h-4 text-amber-400" />
                <span>Cooking &amp; Smoke Control</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                High-heat searing and gas stoves emit ultrafine PM2.5 and NO₂. Use rear burners under an externally vented hood, cover pans with lids, and keep kitchen doors shut while cooking.
              </p>
              <p className="text-[11px] text-slate-400 pt-1 border-t border-white/8">
                <strong>Benefit &amp; limitation:</strong> Vented hoods capture combustion plumes at the source; recirculating charcoal hoods do not exhaust CO or NO₂ outdoors.
              </p>
            </div>
            <div className="glass-surface rounded-2xl p-5 space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#ECF3EF]">
                <Wind className="w-4 h-4 text-teal-400" />
                <span>Budget DIY Filtration</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                A standard box fan taped securely to a 20×20 MERV-13 pleated furnace filter (Corsi-Rosenthal style) delivers high-volume particulate filtration at a fraction of commercial purifier costs.
              </p>
              <p className="text-[11px] text-slate-400 pt-1 border-t border-white/8">
                <strong>Benefit &amp; limitation:</strong> Lowers indoor PM2.5 affordably using low wattage (~40–70W), but MERV-13 media does not remove gaseous NO₂ or odors without activated carbon.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
