import { AlertTriangle, Bike, CheckCircle2, Info, PlusCircle, Sparkles } from 'lucide-react';
import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { fetchMobilityAdviceApi } from '../services/apiClient';
import type {
  EcoActionType,
  EnvironmentalSnapshot,
  MobilityAdviceResult,
  UserProfile,
} from '../types/breathewise';
import { computeMobilityComparisons } from '../utils/mobility';

interface GreenMobilityViewProps {
  env: EnvironmentalSnapshot | null;
  profile: UserProfile;
  onLogTrip: (params: {
    type: EcoActionType;
    label: string;
    distanceKm: number;
    estimatedCo2SavedKg: number;
    points: number;
  }) => void;
}

export function GreenMobilityView({ env, profile, onLogTrip }: GreenMobilityViewProps) {
  const [distanceKm, setDistanceKm] = useState<string>('8');
  const [tripPurpose, setTripPurpose] = useState<string>('Daily office commute');
  const [advice, setAdvice] = useState<MobilityAdviceResult | null>(null);
  const [loadingAdvice, setLoadingAdvice] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loggedBanner, setLoggedBanner] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const parsedDist = Number(distanceKm);
  const hasValidDistance = Number.isFinite(parsedDist) && parsedDist > 0 && parsedDist <= 500;

  const comparisons = hasValidDistance
    ? computeMobilityComparisons(
        parsedDist,
        env?.current.usAqi ?? null,
        env?.current.windSpeed ?? null,
        env?.current.temperature ?? null
      )
    : [];

  const currentCommuteLabel = profile.commuteType.replace(/_/g, ' ');
  const currentModeRow = comparisons.find((row) => row.id === profile.commuteType);
  const bestLowExposureRow = comparisons.find((row) => row.id === 'public_transit');

  async function handleAskGemini() {
    if (!env) {
      setError('Environmental data is loading; wait a moment before requesting AI route advice.');
      return;
    }
    if (!hasValidDistance) {
      setError('Enter a valid trip distance between 0.5 and 500 km first.');
      return;
    }
    setLoadingAdvice(true);
    setError(null);
    try {
      const res = await fetchMobilityAdviceApi(env, profile, parsedDist, tripPurpose);
      setAdvice(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch mobility advice.');
    } finally {
      setLoadingAdvice(false);
    }
  }

  function handleQuickLog(rowId: string, label: string, savedKg: number) {
    if (!hasValidDistance) return;
    const typeMap: Record<string, EcoActionType> = {
      public_transit: 'public_transit',
      carpool: 'carpool',
      cycling: 'cycling',
      walking: 'walking',
    };
    const actionType = typeMap[rowId];
    if (!actionType) return;

    const points = Math.max(10, Math.round(savedKg * 25));
    onLogTrip({
      type: actionType,
      label: `${label} (${parsedDist} km — ${tripPurpose})`,
      distanceKm: parsedDist,
      estimatedCo2SavedKg: savedKg,
      points,
    });
    setLoggedBanner(`Logged ${label} trip (+${points} eco points, est. ${savedKg.toFixed(2)} kg CO₂ saved).`);
    window.setTimeout(() => setLoggedBanner(null), 4000);
  }

  return (
    <div className="space-y-6">
      {/* Header Split Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 glass-surface rounded-2xl p-6 space-y-4">
          <div>
            <h2 className="text-2xl font-bold text-[#F2F7F4]">Green Mobility &amp; Exposure Advisor</h2>
            <p className="text-xs text-slate-400 mt-1">
              Compare emissions across 6 transport modes alongside live air quality &amp; weather safety before choosing how you travel.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="block space-y-1">
              <span className="text-xs text-slate-400 block">One-Way Trip Distance (km)</span>
              <input
                type="number"
                min={0.5}
                max={500}
                step={0.5}
                value={distanceKm}
                onChange={(e) => setDistanceKm(e.target.value)}
                placeholder="Enter km (e.g., 8)"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#08120E] border border-white/10 text-sm font-mono tabular-nums text-[#ECF3EF] focus:outline-none focus:border-emerald-500/60"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs text-slate-400 block">Trip Purpose</span>
              <select
                value={tripPurpose}
                onChange={(e) => setTripPurpose(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#08120E] border border-white/10 text-sm text-[#ECF3EF] focus:outline-none focus:border-emerald-500/60"
              >
                <option value="Daily office commute">Daily office commute</option>
                <option value="School drop-off / pickup">School drop-off / pickup</option>
                <option value="Grocery / local errand">Grocery / local errand</option>
                <option value="Evening fitness / leisure">Evening fitness / leisure</option>
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="text-xs text-slate-400 font-mono tabular-nums">
              {env
                ? `Live context: ${env.location.name} · US AQI ${env.current.usAqi ?? 'N/A'} · Wind ${env.current.windSpeed ?? 'N/A'} km/h`
                : 'Loading live weather & AQI context...'}
            </div>
            <button
              type="button"
              onClick={handleAskGemini}
              disabled={loadingAdvice || !hasValidDistance}
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#06120D] text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap disabled:opacity-50 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{loadingAdvice ? 'Evaluating Route...' : 'Get Gemini Route Recommendation'}</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 relative rounded-2xl overflow-hidden border border-white/10 min-h-[210px]">
          {!imgFailed ? (
            <img
              src="/src/assets/images/green_mobility_transit_1795884270040.jpg"
              alt="Electric tram and shaded urban bicycle lane at dusk"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-emerald-950/70 to-[#0B1712] flex items-center justify-center">
              <Bike className="w-10 h-10 text-emerald-400/70" />
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#07100D]/92 via-[#07100D]/25 to-transparent" />
          <div className="absolute bottom-4 left-4 right-4 text-xs text-slate-200">
            <div className="font-semibold text-white">Carbon vs. Exposure Balance</div>
            <div className="text-slate-300 mt-0.5">
              On high-smog days (AQI &gt; 150), enclosed metro or electric bus transit protects lungs better than intense cycling.
            </div>
          </div>
        </div>
      </div>

      {loggedBanner && (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/40 px-4 py-3 text-xs text-emerald-200">
          {loggedBanner}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-amber-500/35 bg-amber-950/30 p-4 text-xs text-amber-200">
          {error}
        </div>
      )}

      {/* Gemini AI Recommendation Card */}
      {advice && (
        <div className="glass-surface rounded-2xl p-6 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-lg font-semibold text-[#F2F7F4]">
              Recommended Mode: <span className="text-emerald-400">{advice.recommendedMode}</span>
            </h3>
            <span className="text-xs text-slate-400">Alternative: {advice.runnerUpMode}</span>
          </div>
          <p className="text-sm text-slate-200 leading-relaxed">{advice.reasoning}</p>
          <p className="text-xs text-emerald-200/95 leading-relaxed">
            <strong>Vs. Your Current Commute ({currentCommuteLabel}):</strong>{' '}
            {advice.currentModeComparison}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-2 border-t border-white/8 text-xs">
            <p className="text-amber-200/90 leading-relaxed">
              <strong>Exposure Safety:</strong> {advice.exposureWarning}
            </p>
            <p className="text-slate-300 leading-relaxed">
              <strong>Weather Factor:</strong> {advice.weatherImpact}
            </p>
            <p className="text-slate-300 leading-relaxed">
              <strong className="text-emerald-300">Household Benefit:</strong> {advice.householdBenefit}
            </p>
            <p className="text-slate-300 leading-relaxed">
              <strong className="text-teal-300">Environmental Benefit:</strong> {advice.environmentalBenefit}
            </p>
          </div>
          <p className="text-[11px] text-slate-400 pt-2 border-t border-white/8">
            <strong className="text-amber-300/90">Limitations &amp; Assumptions:</strong> {advice.limitationNote}
          </p>
        </div>
      )}

      {/* Your Current Mode vs Alternatives & Trip Consolidation Strip */}
      {hasValidDistance && (
        <div className="glass-surface rounded-2xl p-5 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="space-y-1">
            <div className="text-slate-400">Your Saved Commute Mode</div>
            <div className="text-sm font-semibold text-[#F2F7F4] capitalize">
              {currentCommuteLabel}
            </div>
            <p className="text-slate-300 leading-relaxed">
              {currentModeRow && bestLowExposureRow
                ? `Approx. ${currentModeRow.emissionsKg.toFixed(2)} kg CO₂ for ${parsedDist} km (${currentModeRow.safetyStatus}). Switching to Public Bus/Metro cuts trip CO₂ to ~${bestLowExposureRow.emissionsKg.toFixed(2)} kg while shielding lungs from roadside exhaust.`
                : profile.commuteType === 'remote'
                ? 'Working or studying from home avoids daily tailpipe emissions (~0 kg commute CO₂) and peak rush-hour particulate exposure.'
                : 'Select a positive distance to compare your commute emissions against enclosed transit and shared rides.'}
            </p>
          </div>
          <div className="space-y-1 md:border-l md:border-white/8 md:pl-4">
            <div className="text-slate-400">Trip Consolidation Alternative</div>
            <div className="text-sm font-semibold text-teal-300">
              Combine Errands into One Chained Loop
            </div>
            <p className="text-slate-300 leading-relaxed">
              Grouping two separate {parsedDist} km trips into one consolidated route eliminates a redundant cold-start leg—cutting estimated trip emissions by up to ~50% while reducing total outdoor exposure time.
            </p>
          </div>
        </div>
      )}

      {/* Empty state if distance invalid */}
      {!hasValidDistance ? (
        <div className="glass-surface rounded-2xl p-8 text-center text-xs text-slate-400">
          Enter a positive trip distance (e.g., 5 km or 12 km) to calculate approximate CO₂ emissions and compare alternatives. We never claim emission savings without your distance input.
        </div>
      ) : (
        <>
          {/* Comparison Bar Chart */}
          <div className="glass-surface rounded-2xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-lg font-semibold text-[#ECF3EF]">
                  Estimated Trip Emissions vs. Savings ({parsedDist} km)
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Approximate tailpipe kg CO₂e per passenger using documented UK DEFRA / IPCC urban averages
                </p>
              </div>
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height={256} minWidth={0}>
                <BarChart data={comparisons} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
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
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="emissionsKg" name="Trip Emissions (kg CO₂)" fill="#F59E0B" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="savedVsSoloCarKg" name="Est. Saved vs Solo Car (kg CO₂)" fill="#10B981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Detailed Mode Table */}
          <div className="glass-surface rounded-2xl p-6 space-y-4">
            <div>
              <h3 className="text-lg font-semibold text-[#ECF3EF]">Mode-by-Mode Breakdown &amp; Safety</h3>
              <p className="text-xs text-slate-400 mt-0.5 flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                <span>Figures are approximate planning estimates based on standard fleet averages, not exact vehicle telemetry.</span>
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/10 text-xs text-slate-400">
                    <th className="py-2.5 pr-4 font-medium">Mode</th>
                    <th className="py-2.5 px-3 font-medium text-right">Est. CO₂</th>
                    <th className="py-2.5 px-3 font-medium text-right">Saved vs Car</th>
                    <th className="py-2.5 px-3 font-medium">Exposure Safety</th>
                    <th className="py-2.5 px-3 font-medium">Methodology &amp; Safety Context</th>
                    <th className="py-2.5 pl-3 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/6 text-xs">
                  {comparisons.map((row) => {
                    const isLoggable =
                      row.id === 'public_transit' ||
                      row.id === 'carpool' ||
                      row.id === 'cycling' ||
                      row.id === 'walking';

                    const SafetyIcon = row.safetyStatus === 'Ideal' ? CheckCircle2 : AlertTriangle;
                    const safetyColor =
                      row.safetyStatus === 'Ideal'
                        ? 'text-emerald-400'
                        : row.safetyStatus === 'Caution'
                        ? 'text-amber-400'
                        : 'text-orange-400';

                    const isCurrentMode = row.id === profile.commuteType;

                    return (
                      <tr
                        key={row.id}
                        className={`transition-colors ${
                          isCurrentMode ? 'bg-emerald-950/30' : 'hover:bg-white/3'
                        }`}
                      >
                        <td className="py-3 pr-4 font-semibold text-[#ECF3EF] whitespace-nowrap">
                          <span>{row.label}</span>
                          {isCurrentMode && (
                            <span className="ml-2 text-[11px] font-normal text-emerald-400">
                              (Your current)
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-200 whitespace-nowrap">
                          {row.emissionsKg.toFixed(2)} kg
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-400 whitespace-nowrap">
                          {row.savedVsSoloCarKg.toFixed(2)} kg
                        </td>
                        <td className={`py-3 px-3 whitespace-nowrap font-medium ${safetyColor}`}>
                          <span className="inline-flex items-center gap-1.5">
                            <SafetyIcon className="w-3.5 h-3.5 shrink-0" />
                            <span>{row.safetyStatus}</span>
                          </span>
                        </td>
                        <td className="py-3 px-3 text-slate-400 min-w-[260px]">
                          <div className="text-slate-300">{row.safetyReason}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">{row.assumptionNote}</div>
                        </td>
                        <td className="py-3 pl-3 text-right whitespace-nowrap">
                          {isLoggable ? (
                            <button
                              type="button"
                              onClick={() => handleQuickLog(row.id, row.label, row.savedVsSoloCarKg)}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-200 inline-flex items-center gap-1 text-xs font-medium transition-colors"
                            >
                              <PlusCircle className="w-3.5 h-3.5" />
                              <span>Log Trip</span>
                            </button>
                          ) : (
                            <span className="text-slate-500">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
