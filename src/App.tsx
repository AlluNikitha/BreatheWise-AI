import {
  Activity,
  AlertTriangle,
  Bell,
  Bike,
  CalendarClock,
  Home,
  LayoutDashboard,
  Leaf,
  Menu,
  MessageSquare,
  Settings,
  Wind,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BreatheWiseChatView } from './components/BreatheWiseChatView';
import { DailyPlannerView } from './components/DailyPlannerView';
import { GreenMobilityView } from './components/GreenMobilityView';
import { ImpactTrackerView } from './components/ImpactTrackerView';
import { IndoorSafetyView } from './components/IndoorSafetyView';
import { LiveAirQualityView } from './components/LiveAirQualityView';
import { OverviewDashboard } from './components/OverviewDashboard';
import { SettingsAlertsView } from './components/SettingsAlertsView';
import { fetchEnvironmentApi, fetchOverviewTipsApi } from './services/apiClient';
import type {
  AlertPreferences,
  ChatLanguage,
  ChatMessage,
  EcoActionType,
  EnvironmentalSnapshot,
  LocationInfo,
  LoggedImpactActivity,
  OverviewRecommendation,
  UserProfile,
} from './types/breathewise';
import { evaluateThresholdAlerts, getUsAqiCategory } from './utils/aqi';
import { buildDemoSnapshot } from './utils/demoData';
import {
  DEFAULT_ALERT_PREFS,
  DEFAULT_LOCATION,
  DEFAULT_PROFILE,
  clearAllSavedData,
  loadActivities,
  loadAlertPrefs,
  loadChatHistory,
  loadChecklist,
  loadDemoMode,
  loadJoinedChallenges,
  loadProfile,
  loadSavedLocation,
  saveActivities,
  saveAlertPrefs,
  saveChatHistory,
  saveChecklist,
  saveDemoMode,
  saveJoinedChallenges,
  saveProfile,
  saveSavedLocation,
} from './utils/storage';

type NavTabId =
  | 'overview'
  | 'live'
  | 'planner'
  | 'indoor'
  | 'mobility'
  | 'chat'
  | 'impact'
  | 'settings';

const NAV_ITEMS: Array<{ id: NavTabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'live', label: 'Live Air Quality', icon: Activity },
  { id: 'planner', label: 'My Daily Planner', icon: CalendarClock },
  { id: 'indoor', label: 'Indoor Air Safety', icon: Home },
  { id: 'mobility', label: 'Green Mobility', icon: Bike },
  { id: 'chat', label: 'BreatheWise AI Chat', icon: MessageSquare },
  { id: 'impact', label: 'Impact Tracker', icon: Leaf },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTabId>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [currentLocation, setCurrentLocation] = useState<LocationInfo>(() => loadSavedLocation());
  const [isDemoMode, setIsDemoMode] = useState<boolean>(() => loadDemoMode());
  const [profile, setProfile] = useState<UserProfile>(() => loadProfile());
  const [alertPrefs, setAlertPrefs] = useState<AlertPreferences>(() => loadAlertPrefs());
  const [activities, setActivities] = useState<LoggedImpactActivity[]>(() => loadActivities());
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() => loadChatHistory());
  const [checklist, setChecklist] = useState<Record<string, boolean>>(() => loadChecklist());
  const [joinedChallenges, setJoinedChallenges] = useState<string[]>(() => loadJoinedChallenges());

  const [env, setEnv] = useState<EnvironmentalSnapshot | null>(null);
  const [loadingEnv, setLoadingEnv] = useState<boolean>(false);
  const [envError, setEnvError] = useState<string | null>(null);

  const [recommendations, setRecommendations] = useState<OverviewRecommendation[]>([]);
  const [loadingTips, setLoadingTips] = useState<boolean>(false);
  const [tipsError, setTipsError] = useState<string | null>(null);

  const lastBrowserNotifiedRef = useRef<string>('');

  const loadEnvironmentalData = useCallback(
    async (loc: LocationInfo, demo: boolean) => {
      if (demo) {
        const demoData = buildDemoSnapshot();
        setEnv(demoData);
        setEnvError(null);
        setLoadingEnv(false);
        return;
      }

      setLoadingEnv(true);
      setEnvError(null);
      setEnv((prev) => {
        if (!prev) return null;
        const sameSpot =
          !prev.isDemo &&
          Math.abs(prev.location.latitude - loc.latitude) < 0.01 &&
          Math.abs(prev.location.longitude - loc.longitude) < 0.01;
        return sameSpot ? prev : null;
      });
      try {
        const data = await fetchEnvironmentApi(loc);
        setEnv(data);
      } catch (err) {
        setEnvError(
          err instanceof Error ? err.message : 'Unable to fetch Open-Meteo environmental readings.'
        );
      } finally {
        setLoadingEnv(false);
      }
    },
    []
  );

  useEffect(() => {
    loadEnvironmentalData(currentLocation, isDemoMode);
  }, [currentLocation, isDemoMode, loadEnvironmentalData]);

  const refreshOverviewTips = useCallback(
    async (snapshot: EnvironmentalSnapshot | null, userProf: UserProfile) => {
      if (!snapshot) return;
      setLoadingTips(true);
      setTipsError(null);
      try {
        const res = await fetchOverviewTipsApi(snapshot, userProf);
        setRecommendations(res.recommendations);
      } catch (err) {
        const msg = err instanceof Error ? err.message.toLowerCase() : '';
        if (!msg.includes('rate or quota') && !msg.includes('configured')) {
          await new Promise((r) => setTimeout(r, 900));
          try {
            const retryRes = await fetchOverviewTipsApi(snapshot, userProf);
            setRecommendations(retryRes.recommendations);
            return;
          } catch (retryErr) {
            const finalErr = retryErr ?? err;
            setTipsError(
              finalErr instanceof Error ? finalErr.message : 'Unable to generate AI recommendations.'
            );
            return;
          }
        }
        setTipsError(err instanceof Error ? err.message : 'Unable to generate AI recommendations.');
      } finally {
        setLoadingTips(false);
      }
    },
    []
  );

  useEffect(() => {
    if (env) {
      refreshOverviewTips(env, profile);
    }
  }, [env?.location.latitude, env?.location.longitude, env?.isDemo]);

  const activeAlerts = useMemo(
    () => evaluateThresholdAlerts(env, alertPrefs),
    [env, alertPrefs]
  );

  useEffect(() => {
    if (
      alertPrefs.browserNotificationsEnabled &&
      activeAlerts.length > 0 &&
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted'
    ) {
      const topAlert = activeAlerts[0];
      if (lastBrowserNotifiedRef.current !== topAlert.id) {
        lastBrowserNotifiedRef.current = topAlert.id;
        new Notification(topAlert.title, {
          body: `${topAlert.message} ${topAlert.action}`,
        });
      }
    }
  }, [activeAlerts, alertPrefs.browserNotificationsEnabled]);

  function handleSelectLocation(loc: LocationInfo) {
    setCurrentLocation(loc);
    saveSavedLocation(loc);
    const updatedProfile: UserProfile = {
      ...profile,
      city: loc.name,
      latitude: loc.latitude,
      longitude: loc.longitude,
    };
    setProfile(updatedProfile);
    saveProfile(updatedProfile);
  }

  function handleToggleDemoMode(enabled: boolean) {
    setIsDemoMode(enabled);
    saveDemoMode(enabled);
  }

  function handleSaveProfile(updated: UserProfile) {
    setProfile(updated);
    saveProfile(updated);
    if (env) {
      refreshOverviewTips(env, updated);
    }
  }

  function handleUpdateAlertPrefs(next: AlertPreferences) {
    setAlertPrefs(next);
    saveAlertPrefs(next);
  }

  function handleAddActivity(entry: {
    type: EcoActionType;
    label: string;
    distanceKm: number;
    estimatedCo2SavedKg: number;
    points: number;
    notes?: string;
  }) {
    const newItem: LoggedImpactActivity = {
      ...entry,
      id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
    };
    const next = [newItem, ...activities];
    setActivities(next);
    saveActivities(next);
  }

  function handleRemoveActivity(id: string) {
    const next = activities.filter((a) => a.id !== id);
    setActivities(next);
    saveActivities(next);
  }

  function handleUpdateChatMessages(next: ChatMessage[]) {
    setChatMessages(next);
    saveChatHistory(next);
  }

  function handleChangeLanguage(lang: ChatLanguage) {
    const nextProfile = { ...profile, preferredLanguage: lang };
    setProfile(nextProfile);
    saveProfile(nextProfile);
  }

  function handleToggleChecklist(id: string) {
    const next = { ...checklist, [id]: !checklist[id] };
    setChecklist(next);
    saveChecklist(next);
  }

  function handleToggleChallenge(id: string) {
    const next = joinedChallenges.includes(id)
      ? joinedChallenges.filter((c) => c !== id)
      : [...joinedChallenges, id];
    setJoinedChallenges(next);
    saveJoinedChallenges(next);
  }

  function handleResetAllData() {
    clearAllSavedData();
    setProfile(DEFAULT_PROFILE);
    setAlertPrefs(DEFAULT_ALERT_PREFS);
    setActivities([]);
    setChatMessages([]);
    setChecklist({});
    setJoinedChallenges([]);
    setIsDemoMode(false);
    setCurrentLocation(DEFAULT_LOCATION);
  }

  const activeNavLabel = NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'Overview';
  const currentUsAqi = env?.current.usAqi ?? null;
  const headerAqiCat = getUsAqiCategory(currentUsAqi);

  return (
    <div className="min-h-screen bg-[#07100D] text-[#ECF3EF] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 border-r border-white/8 bg-[#08130F] sticky top-0 h-screen">
        <div className="px-6 py-5 border-b border-white/8 flex items-center gap-2.5">
          <Wind className="w-5 h-5 text-emerald-400 shrink-0" />
          <span className="font-display text-lg font-bold tracking-tight text-[#F2F7F4] whitespace-nowrap">
            BreatheWise AI
          </span>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Main Navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full px-3.5 py-2.5 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white border border-transparent'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/8 text-xs text-slate-400 space-y-1">
          <div className="text-slate-300 font-medium truncate">
            {env?.location.name ?? currentLocation.name}
          </div>
          <div className={`font-mono tabular-nums font-medium ${headerAqiCat.textColor}`}>
            US AQI: {currentUsAqi !== null ? Math.round(currentUsAqi) : '—'} · {headerAqiCat.shortLabel}
          </div>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] bg-[#08130F] border-r border-white/10 h-full flex flex-col z-10">
            <div className="px-5 py-4 border-b border-white/8 flex items-center justify-between">
              <span className="font-display text-lg font-bold text-[#F2F7F4]">BreatheWise AI</span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation"
                className="p-1.5 rounded-lg text-slate-300 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full px-3.5 py-2.5 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors ${
                      active
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        : 'text-slate-300 hover:bg-white/5 hover:text-white border border-transparent'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Top Bar (3 zones) */}
        <header className="sticky top-0 z-30 h-14 px-4 sm:px-6 border-b border-white/8 bg-[#07100D]/90 backdrop-blur-md flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/5"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="lg:hidden font-display font-bold text-[#F2F7F4] whitespace-nowrap">
                BreatheWise AI
              </span>
              <span className="lg:hidden text-slate-500" aria-hidden="true">
                /
              </span>
              <span className="text-slate-300 font-medium truncate">{activeNavLabel}</span>
              <span className="hidden sm:inline text-slate-500" aria-hidden="true">
                ·
              </span>
              <span className="hidden sm:inline text-xs text-slate-400 truncate">
                {env?.location.name ?? currentLocation.name}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="relative group">
              <button
                type="button"
                onClick={() => setActiveTab('live')}
                aria-describedby="header-aqi-hovercard"
                className={`px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors hover:brightness-110 ${headerAqiCat.surfaceTint}`}
              >
                <Activity className={`w-3.5 h-3.5 shrink-0 ${headerAqiCat.textColor}`} />
                <span className={`font-mono tabular-nums font-semibold ${headerAqiCat.textColor}`}>
                  {loadingEnv && currentUsAqi === null
                    ? 'AQI …'
                    : currentUsAqi !== null
                    ? `${Math.round(currentUsAqi)} US AQI`
                    : 'AQI N/A'}
                </span>
                <span className={`hidden sm:inline ${headerAqiCat.textColor}`} aria-hidden="true">
                  ·
                </span>
                <span className={`hidden sm:inline ${headerAqiCat.textColor}`}>
                  {headerAqiCat.shortLabel}
                </span>
              </button>

              {/* Hover / Focus Health Advice & Activity Card */}
              <div
                id="header-aqi-hovercard"
                role="tooltip"
                className="absolute right-0 top-full mt-2 w-72 sm:w-80 max-w-[calc(100vw-2rem)] rounded-xl bg-[#0B1712] border border-white/12 shadow-2xl p-4 space-y-2.5 z-50 opacity-0 pointer-events-none translate-y-1 group-hover:opacity-100 group-hover:pointer-events-auto group-hover:translate-y-0 group-focus-within:opacity-100 group-focus-within:pointer-events-auto group-focus-within:translate-y-0 transition-all duration-150"
              >
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/8">
                  <span className={`text-xs font-semibold ${headerAqiCat.textColor}`}>
                    {headerAqiCat.label}
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-slate-400">
                    US AQI {headerAqiCat.range}
                  </span>
                </div>

                <div className="space-y-1">
                  <div className="text-[11px] font-medium text-slate-400">Health Advice</div>
                  <p className="text-xs text-slate-200 leading-relaxed">{headerAqiCat.guidance}</p>
                </div>

                <div className="space-y-1 pt-1 border-t border-white/8">
                  <div className="text-[11px] font-medium text-slate-400">Suggested Activities</div>
                  <ul className="space-y-1 text-xs text-slate-300">
                    {headerAqiCat.activitySuggestions.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-1.5 leading-snug">
                        <span className={`mt-0.5 ${headerAqiCat.textColor}`} aria-hidden="true">
                          •
                        </span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-1.5 border-t border-white/8 flex items-center justify-between text-[11px] text-emerald-400">
                  <span>Click badge for live charts &amp; map</span>
                  {env?.current.pm25 !== null && env?.current.pm25 !== undefined && (
                    <span className="font-mono tabular-nums text-slate-400">
                      PM2.5 {env.current.pm25.toFixed(1)} µg/m³
                    </span>
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                activeAlerts.length > 0
                  ? 'bg-amber-500/20 border border-amber-500/40 text-amber-200 hover:bg-amber-500/30'
                  : 'bg-white/5 border border-white/10 text-slate-300 hover:bg-white/10'
              }`}
            >
              <Bell className="w-3.5 h-3.5" />
              <span>
                {activeAlerts.length > 0
                  ? `${activeAlerts.length} Alert${activeAlerts.length > 1 ? 's' : ''}`
                  : 'Alerts'}
              </span>
            </button>
          </div>
        </header>

        {/* Demo Mode & Threshold Alert Banners */}
        <div className="px-4 sm:px-6 lg:px-8 pt-4 space-y-2.5 max-w-[1360px] w-full mx-auto">
          {isDemoMode && (
            <div className="rounded-xl border border-amber-500/35 bg-amber-950/30 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="text-amber-200">
                <strong>DEMO MODE ACTIVE:</strong> Displaying labelled sample winter smog data rather than live Open-Meteo telemetry.
              </div>
              <button
                type="button"
                onClick={() => handleToggleDemoMode(false)}
                className="px-3 py-1 rounded-lg bg-amber-500 text-[#07100D] font-semibold whitespace-nowrap"
              >
                Switch to Live Data
              </button>
            </div>
          )}

          {activeAlerts.length > 0 && activeTab !== 'settings' && (
            <div className="rounded-xl border border-orange-500/35 bg-orange-950/30 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-orange-100">
                <AlertTriangle className="w-4 h-4 text-orange-400 shrink-0" />
                <span>
                  <strong>{activeAlerts[0].title}:</strong> {activeAlerts[0].action}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className="text-orange-300 hover:text-orange-200 font-medium whitespace-nowrap"
              >
                Manage Alerts →
              </button>
            </div>
          )}
        </div>

        {/* Active Module Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1360px] w-full mx-auto">
          {activeTab === 'overview' && (
            <OverviewDashboard
              env={env}
              loadingEnv={loadingEnv}
              envError={envError}
              onRetryEnv={() => loadEnvironmentalData(currentLocation, isDemoMode)}
              currentLocation={currentLocation}
              onSelectLocation={handleSelectLocation}
              isDemoMode={isDemoMode}
              onEnableDemoMode={() => handleToggleDemoMode(true)}
              onExitDemoMode={() => handleToggleDemoMode(false)}
              profile={profile}
              recommendations={recommendations}
              loadingTips={loadingTips}
              tipsError={tipsError}
              onRefreshTips={() => refreshOverviewTips(env, profile)}
              activities={activities}
              onNavigate={(tab) => setActiveTab(tab as NavTabId)}
            />
          )}

          {activeTab === 'live' && (
            <LiveAirQualityView
              env={env}
              loadingEnv={loadingEnv}
              envError={envError}
              onRetryEnv={() => loadEnvironmentalData(currentLocation, isDemoMode)}
              currentLocation={currentLocation}
              onSelectLocation={handleSelectLocation}
              isDemoMode={isDemoMode}
              onExitDemoMode={() => handleToggleDemoMode(false)}
            />
          )}

          {activeTab === 'planner' && (
            <DailyPlannerView
              env={env}
              profile={profile}
              onSaveProfile={handleSaveProfile}
              isDemoMode={isDemoMode}
              onEnableDemoMode={() => handleToggleDemoMode(true)}
              onExitDemoMode={() => handleToggleDemoMode(false)}
            />
          )}

          {activeTab === 'indoor' && (
            <IndoorSafetyView
              env={env}
              profile={profile}
              checklist={checklist}
              onToggleChecklist={handleToggleChecklist}
            />
          )}

          {activeTab === 'mobility' && (
            <GreenMobilityView
              env={env}
              profile={profile}
              onLogTrip={(params) => handleAddActivity(params)}
            />
          )}

          {activeTab === 'chat' && (
            <BreatheWiseChatView
              env={env}
              profile={profile}
              messages={chatMessages}
              onUpdateMessages={handleUpdateChatMessages}
              language={profile.preferredLanguage}
              onChangeLanguage={handleChangeLanguage}
            />
          )}

          {activeTab === 'impact' && (
            <ImpactTrackerView
              activities={activities}
              onAddActivity={handleAddActivity}
              onRemoveActivity={handleRemoveActivity}
              joinedChallenges={joinedChallenges}
              onToggleChallenge={handleToggleChallenge}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsAlertsView
              env={env}
              alertPrefs={alertPrefs}
              onUpdateAlertPrefs={handleUpdateAlertPrefs}
              activeAlerts={activeAlerts}
              isDemoMode={isDemoMode}
              onToggleDemoMode={handleToggleDemoMode}
              onResetAllData={handleResetAllData}
            />
          )}
        </main>
      </div>
    </div>
  );
}
