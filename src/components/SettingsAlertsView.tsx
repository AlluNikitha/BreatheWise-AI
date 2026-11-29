import { AlertTriangle, Bell, Info, RotateCcw, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import type { AlertEvent, AlertPreferences, EnvironmentalSnapshot } from '../types/breathewise';
import { formatTimestamp } from '../utils/aqi';

interface SettingsAlertsViewProps {
  env: EnvironmentalSnapshot | null;
  alertPrefs: AlertPreferences;
  onUpdateAlertPrefs: (next: AlertPreferences) => void;
  activeAlerts: AlertEvent[];
  isDemoMode: boolean;
  onToggleDemoMode: (enabled: boolean) => void;
  onResetAllData: () => void;
}

export function SettingsAlertsView({
  env,
  alertPrefs,
  onUpdateAlertPrefs,
  activeAlerts,
  isDemoMode,
  onToggleDemoMode,
  onResetAllData,
}: SettingsAlertsViewProps) {
  const [notifStatus, setNotifStatus] = useState<string>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'Browser Notification API unavailable in this browser';
    }
    return `Browser permission: ${Notification.permission}`;
  });
  const [confirmReset, setConfirmReset] = useState(false);

  async function handleEnableBrowserNotifications() {
    if (!('Notification' in window)) {
      setNotifStatus('Browser notifications are not supported here; in-app alerts remain active.');
      return;
    }
    const perm = await Notification.requestPermission();
    setNotifStatus(`Browser permission: ${perm}`);
    onUpdateAlertPrefs({
      ...alertPrefs,
      browserNotificationsEnabled: perm === 'granted',
    });
  }

  return (
    <div className="space-y-6">
      <div className="glass-surface rounded-2xl p-6 space-y-2">
        <h2 className="text-2xl font-bold text-[#F2F7F4]">Smart Alerts &amp; Settings</h2>
        <p className="text-xs text-slate-400">
          Configure personal AQI &amp; PM2.5 warning thresholds, manage Demo Mode, and inspect active alerts.
        </p>
      </div>

      {/* Active Alerts Section */}
      <div className="glass-surface rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h3 className="text-lg font-semibold text-[#ECF3EF] flex items-center gap-2">
            <Bell className="w-4 h-4 text-emerald-400" />
            <span>Active Threshold Alerts</span>
          </h3>
          {env && (
            <span className="text-xs font-mono tabular-nums text-slate-400">
              Evaluated against {env.location.name} ({formatTimestamp(env.fetchedAt)})
            </span>
          )}
        </div>

        <div className="rounded-xl bg-white/4 border border-white/8 px-4 py-3 flex items-start gap-2.5 text-xs text-slate-300">
          <Info className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
          <span>
            <strong>Alert Delivery Mode:</strong> Warnings below are live <strong>in-app alerts</strong> evaluated whenever readings load or refresh in your browser session (optional Desktop Browser Notifications when granted). They are not background server push notifications when the tab is closed.
          </span>
        </div>

        {activeAlerts.length === 0 ? (
          <div className="rounded-xl border border-emerald-500/25 bg-emerald-950/25 p-4 text-xs text-emerald-200">
            No thresholds are currently breached for {env?.location.name ?? 'the active location'}.
          </div>
        ) : (
          <div className="space-y-3">
            {activeAlerts.map((al) => {
              const Icon = al.level === 'critical' ? ShieldAlert : AlertTriangle;
              const style =
                al.level === 'critical'
                  ? 'border-orange-500/40 bg-orange-950/35 text-orange-100'
                  : 'border-amber-500/35 bg-amber-950/30 text-amber-100';
              return (
                <div key={al.id} className={`rounded-xl border p-4 space-y-1.5 ${style}`}>
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-sm font-semibold">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{al.title}</span>
                    </div>
                    <span className="text-[11px] font-mono tabular-nums opacity-80">
                      {formatTimestamp(al.timestamp)}
                    </span>
                  </div>
                  <p className="text-xs opacity-90">{al.message}</p>
                  <p className="text-xs font-medium">Recommended action: {al.action}</p>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Threshold Preferences & Demo Mode */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 glass-surface rounded-2xl p-6 space-y-4">
          <h3 className="text-lg font-semibold text-[#ECF3EF]">AQI &amp; PM2.5 Thresholds</h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="space-y-1 block">
              <span className="text-xs text-slate-400 block">Warning US AQI</span>
              <input
                type="number"
                min={25}
                max={400}
                value={alertPrefs.warningAqiThreshold}
                onChange={(e) =>
                  onUpdateAlertPrefs({
                    ...alertPrefs,
                    warningAqiThreshold: Math.max(25, Number(e.target.value)),
                  })
                }
                className="w-full px-3 py-2 rounded-xl bg-[#08120E] border border-white/10 text-sm font-mono tabular-nums text-[#ECF3EF]"
              />
            </label>

            <label className="space-y-1 block">
              <span className="text-xs text-slate-400 block">Critical US AQI</span>
              <input
                type="number"
                min={50}
                max={500}
                value={alertPrefs.criticalAqiThreshold}
                onChange={(e) =>
                  onUpdateAlertPrefs({
                    ...alertPrefs,
                    criticalAqiThreshold: Math.max(50, Number(e.target.value)),
                  })
                }
                className="w-full px-3 py-2 rounded-xl bg-[#08120E] border border-white/10 text-sm font-mono tabular-nums text-[#ECF3EF]"
              />
            </label>

            <label className="space-y-1 block">
              <span className="text-xs text-slate-400 block">PM2.5 Alert (µg/m³)</span>
              <input
                type="number"
                min={5}
                max={300}
                value={alertPrefs.pm25Threshold}
                onChange={(e) =>
                  onUpdateAlertPrefs({
                    ...alertPrefs,
                    pm25Threshold: Math.max(5, Number(e.target.value)),
                  })
                }
                className="w-full px-3 py-2 rounded-xl bg-[#08120E] border border-white/10 text-sm font-mono tabular-nums text-[#ECF3EF]"
              />
            </label>
          </div>

          <div className="space-y-3 pt-2 border-t border-white/8">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <div className="text-sm font-medium text-[#ECF3EF]">In-App Threshold Warnings</div>
                <div className="text-xs text-slate-400">
                  Show immediate warnings inside BreatheWise AI when thresholds cross
                </div>
              </div>
              <input
                type="checkbox"
                checked={alertPrefs.inAppAlertsEnabled}
                onChange={(e) =>
                  onUpdateAlertPrefs({ ...alertPrefs, inAppAlertsEnabled: e.target.checked })
                }
                className="w-4 h-4 accent-emerald-500"
              />
            </label>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
              <div>
                <div className="text-sm font-medium text-[#ECF3EF]">Desktop Browser Alerts</div>
                <div className="text-xs text-slate-400">{notifStatus}</div>
              </div>
              <button
                type="button"
                onClick={handleEnableBrowserNotifications}
                className="px-3.5 py-2 rounded-xl bg-white/8 hover:bg-white/14 border border-white/10 text-xs font-medium text-slate-200 whitespace-nowrap shrink-0"
              >
                Request Browser Permission
              </button>
            </div>
          </div>
        </div>

        {/* Demo Mode & Local Data Controls */}
        <div className="lg:col-span-5 glass-surface rounded-2xl p-6 space-y-5">
          <div className="space-y-2">
            <h3 className="text-lg font-semibold text-[#ECF3EF]">Demo Mode &amp; Data</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Demo Mode loads a clearly labelled winter smog sample dataset for offline demos without touching live Open-Meteo telemetry.
            </p>
            <label className="flex items-center justify-between gap-3 rounded-xl bg-white/4 border border-white/8 p-3.5 cursor-pointer mt-2">
              <div>
                <div className="text-sm font-medium text-[#ECF3EF]">
                  Demo Mode (Sample Smog Data)
                </div>
                <div className="text-xs text-slate-400">
                  {isDemoMode ? 'Active — labelled sample scenario' : 'Off — using live Open-Meteo data'}
                </div>
              </div>
              <input
                type="checkbox"
                checked={isDemoMode}
                onChange={(e) => onToggleDemoMode(e.target.checked)}
                className="w-4 h-4 accent-amber-400"
              />
            </label>
          </div>

          <div className="pt-3 border-t border-white/8 space-y-2.5">
            <div className="text-sm font-medium text-[#ECF3EF]">Reset Local Browser Storage</div>
            <p className="text-xs text-slate-400">
              Clears your saved household profile, impact tracker activities, checklist, and chat history from this device.
            </p>
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="px-3.5 py-2 rounded-xl bg-rose-950/40 hover:bg-rose-950/60 border border-rose-500/30 text-xs font-medium text-rose-200 inline-flex items-center gap-2"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Saved Data</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onResetAllData();
                    setConfirmReset(false);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-rose-500 text-white text-xs font-semibold"
                >
                  Confirm Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-3.5 py-2 rounded-xl bg-white/8 text-slate-300 text-xs"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
