import {
  BrainCircuit,
  CloudRain,
  Globe,
  History,
  MessageSquare,
  RotateCw,
  Send,
  ShieldCheck,
  Thermometer,
  Trash2,
  Wind,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { sendChatMessageApi } from '../services/apiClient';
import type {
  ChatLanguage,
  ChatMessage,
  EnvironmentalSnapshot,
  UserProfile,
} from '../types/breathewise';
import { describeWeatherCode } from '../utils/aqi';

interface BreatheWiseChatViewProps {
  env: EnvironmentalSnapshot | null;
  profile: UserProfile;
  messages: ChatMessage[];
  onUpdateMessages: (next: ChatMessage[]) => void;
  language: ChatLanguage;
  onChangeLanguage: (lang: ChatLanguage) => void;
}

const LANGUAGES: Array<{ id: ChatLanguage; label: string; native: string }> = [
  { id: 'en', label: 'English', native: 'English' },
  { id: 'te', label: 'Telugu', native: 'తెలుగు' },
  { id: 'hi', label: 'Hindi', native: 'हिन्दी' },
  { id: 'ml', label: 'Malayalam', native: 'മലയാളം' },
];

const STARTER_PROMPTS = [
  'Will it rain today? What is the weather & activity forecast?',
  "Give me today's weather & AQI report with safety measures for children, adults, and seniors.",
  'Is it safe to jog today?',
  'How can I protect my family from smog?',
  'How can I improve my indoor air quality?',
  'What is the best transport alternative?',
];

export function BreatheWiseChatView({
  env,
  profile,
  messages,
  onUpdateMessages,
  language,
  onChangeLanguage,
}: BreatheWiseChatViewProps) {
  const [input, setInput] = useState('');
  const [deepThinking, setDeepThinking] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failedPrompt, setFailedPrompt] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  const next24h = env ? env.hourly.filter((h) => h.isForecast).slice(0, 24) : [];
  const peakRainProb = next24h.reduce<number | null>(
    (max, pt) => (typeof pt.precipProb === 'number' && (max === null || pt.precipProb > max) ? pt.precipProb : max),
    null
  );
  const todayIsoDate = (env?.current.time ?? new Date().toISOString()).slice(0, 10);
  const todayDaily = env
    ? env.daily.find((d) => d.date === todayIsoDate) ?? env.daily[0]
    : undefined;
  const rainWindowLabel = (() => {
    const rainy = next24h.filter((h) => typeof h.precipProb === 'number' && h.precipProb >= 30);
    if (rainy.length === 0) return 'Dry outlook (<30% chance)';
    return `Likely around ${rainy
      .slice(0, 3)
      .map((r) => `${r.label} (${r.precipProb}%)`)
      .join(', ')}`;
  })();

  async function submitQuestion(text: string) {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    if (!env) {
      setError('Environmental context is still loading. Wait a moment before asking.');
      return;
    }

    const previousMessages = messages;
    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: trimmed,
      language,
      timestamp: new Date().toISOString(),
    };

    const nextHistory = [...previousMessages, userMsg];
    onUpdateMessages(nextHistory);
    setInput('');
    setError(null);
    setFailedPrompt(null);
    setSending(true);

    try {
      const res = await sendChatMessageApi({
        message: trimmed,
        history: previousMessages,
        language,
        deepThinking,
        env,
        profile,
      });

      const assistantMsg: ChatMessage = {
        id: `ai-${Date.now()}`,
        role: 'assistant',
        content: res.reply,
        language: res.language,
        timestamp: res.timestamp,
        usedDeepThinking: deepThinking,
        contextLabel: `${env.location.name} · US AQI ${env.current.usAqi ?? 'N/A'}`,
      };

      onUpdateMessages([...nextHistory, assistantMsg]);
    } catch (err) {
      // Roll back the unsent user bubble so failed calls do not leave orphaned messages in history
      onUpdateMessages(previousMessages);
      setInput(trimmed);
      setFailedPrompt(trimmed);
      setError(err instanceof Error ? err.message : 'Unable to reach BreatheWise AI.');
    } finally {
      setSending(false);
    }
  }

  function handleRemoveMessage(id: string) {
    onUpdateMessages(messages.filter((m) => m.id !== id));
  }

  function handleRemovePreviousHistory() {
    if (messages.length <= 2) {
      onUpdateMessages([]);
      return;
    }
    // Keep only the latest exchange (last 2 messages) and discard older history
    onUpdateMessages(messages.slice(-2));
  }

  function handleClearAllHistory() {
    onUpdateMessages([]);
    setError(null);
    setFailedPrompt(null);
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    submitQuestion(input);
  }

  function handleGenerateFullReport() {
    submitQuestion(
      `Based on ${env?.location.name ?? 'current'} live weather and air quality forecast, give me a concise decision report: (1) Will it rain today and what will temperatures and wind be like? (2) What outdoor activities or commutes are safe right now? (3) Specific safety measures for Children, Adults, and Seniors (60+).`
    );
  }

  return (
    <div className="space-y-4">
      {/* Header & Language / Thinking Controls */}
      <div className="glass-surface rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#F2F7F4]">BreatheWise AI Assistant</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {env
              ? `Synced context (${env.isDemo ? 'DEMO DATA' : 'Live Open-Meteo'}): ${env.location.name} · US AQI ${env.current.usAqi ?? 'N/A'} · PM2.5 ${env.current.pm25 ?? 'N/A'} µg/m³ · ${env.current.temperature ?? 'N/A'}°C`
              : 'Waiting for environmental context...'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap items-center gap-1.5 bg-[#08120E] p-1 rounded-xl border border-white/8">
            <Globe className="w-3.5 h-3.5 text-emerald-400 ml-2 mr-1 shrink-0" />
            {LANGUAGES.map((lang) => (
              <button
                key={lang.id}
                type="button"
                onClick={() => onChangeLanguage(lang.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                  language === lang.id
                    ? 'bg-emerald-500 text-[#06120D]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {lang.native}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setDeepThinking((prev) => !prev)}
            className={`px-3 py-1.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
              deepThinking
                ? 'bg-teal-500/15 border-teal-500/40 text-teal-200'
                : 'bg-white/5 border-white/10 text-slate-300'
            }`}
          >
            <BrainCircuit className="w-3.5 h-3.5" />
            <span>Deep Reasoning: {deepThinking ? 'High' : 'Standard'}</span>
          </button>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={handleClearAllHistory}
              className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-rose-950/50 border border-white/10 hover:border-rose-500/35 text-xs text-slate-300 hover:text-rose-200 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear History</span>
            </button>
          )}
        </div>
      </div>

      {/* Live Weather Prediction & All-Age Decision Strip */}
      {env && (
        <div className="glass-surface rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-1 text-xs">
            <div className="rounded-xl bg-white/4 border border-white/8 px-3 py-2">
              <div className="text-slate-400 flex items-center gap-1.5">
                <CloudRain className="w-3.5 h-3.5 text-teal-400" />
                <span>24h Rain Chance</span>
              </div>
              <div className="font-mono tabular-nums text-sm font-semibold text-[#F2F7F4] mt-0.5">
                {peakRainProb !== null ? `Up to ${peakRainProb}%` : 'Unavailable'}
              </div>
              <div className="text-[11px] text-slate-400 truncate" title={rainWindowLabel}>
                {rainWindowLabel}
              </div>
            </div>

            <div className="rounded-xl bg-white/4 border border-white/8 px-3 py-2">
              <div className="text-slate-400 flex items-center gap-1.5">
                <Thermometer className="w-3.5 h-3.5 text-emerald-400" />
                <span>Weather &amp; Range</span>
              </div>
              <div className="font-mono tabular-nums text-sm font-semibold text-[#F2F7F4] mt-0.5">
                {todayDaily?.tempMin !== null && todayDaily?.tempMin !== undefined && todayDaily?.tempMax !== null && todayDaily?.tempMax !== undefined
                  ? `${Math.round(todayDaily.tempMin)}° / ${Math.round(todayDaily.tempMax)}°C`
                  : env.current.temperature !== null
                  ? `${env.current.temperature.toFixed(1)}°C`
                  : 'N/A'}
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                {describeWeatherCode(env.current.weatherCode)}
              </div>
            </div>

            <div className="rounded-xl bg-white/4 border border-white/8 px-3 py-2">
              <div className="text-slate-400 flex items-center gap-1.5">
                <Wind className="w-3.5 h-3.5 text-teal-400" />
                <span>Wind &amp; UV Peak</span>
              </div>
              <div className="font-mono tabular-nums text-sm font-semibold text-[#F2F7F4] mt-0.5">
                {env.current.windSpeed !== null ? `${env.current.windSpeed.toFixed(1)} km/h` : 'N/A'}
              </div>
              <div className="text-[11px] text-slate-400">
                Max UV: {todayDaily?.uvIndexMax !== null && todayDaily?.uvIndexMax !== undefined ? todayDaily.uvIndexMax.toFixed(1) : 'N/A'}
              </div>
            </div>

            <div className="rounded-xl bg-white/4 border border-white/8 px-3 py-2">
              <div className="text-slate-400 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>Age Coverage</span>
              </div>
              <div className="text-sm font-semibold text-emerald-300 mt-0.5">All Ages</div>
              <div className="text-[11px] text-slate-400 truncate">
                Kids · Adults · Seniors
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleGenerateFullReport}
            disabled={sending}
            className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#06120D] text-xs font-semibold whitespace-nowrap shrink-0 transition-colors disabled:opacity-50"
          >
            Generate Weather &amp; All-Age Safety Report
          </button>
        </div>
      )}

      {/* Chat Thread Container */}
      <div className="glass-surface rounded-2xl flex flex-col min-h-[460px] h-[540px] overflow-hidden">
        {messages.length > 0 && (
          <div className="px-4 py-2.5 border-b border-white/8 bg-[#08120E]/90 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-slate-400">
              <History className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="font-mono tabular-nums">
                {messages.length} message{messages.length === 1 ? '' : 's'} in local history
              </span>
            </div>
            <div className="flex items-center gap-2">
              {messages.length > 2 && (
                <button
                  type="button"
                  onClick={handleRemovePreviousHistory}
                  disabled={sending}
                  className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] text-slate-200 whitespace-nowrap transition-colors disabled:opacity-50"
                >
                  Remove Previous History
                </button>
              )}
              <button
                type="button"
                onClick={handleClearAllHistory}
                disabled={sending}
                className="px-2.5 py-1 rounded-lg bg-rose-950/40 hover:bg-rose-950/65 border border-rose-500/30 text-[11px] text-rose-200 inline-flex items-center gap-1 whitespace-nowrap transition-colors disabled:opacity-50"
              >
                <Trash2 className="w-3 h-3" />
                <span>Clear All</span>
              </button>
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-2xl mx-auto space-y-5">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
                <MessageSquare className="w-6 h-6 text-emerald-400" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-lg font-semibold text-[#F2F7F4]">
                  Ask about today&rsquo;s weather, rain outlook &amp; all-age safety
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Powered by Gemini with live Open-Meteo air quality and weather forecasts. Ask whether it will rain today, get an outdoor decision report for children, adults, and seniors, or switch to తెలుగు, हिन्दी, or മലയാളം above.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full">
                {STARTER_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => submitQuestion(q)}
                    className="text-left px-3.5 py-2.5 rounded-xl bg-white/4 hover:bg-emerald-500/12 border border-white/8 hover:border-emerald-500/35 text-xs text-slate-200 transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`group flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`relative max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-sm leading-relaxed space-y-1.5 ${
                      msg.role === 'user'
                        ? 'bg-emerald-500 text-[#06120D] font-medium'
                        : 'bg-[#0B1712] border border-white/10 text-slate-200'
                    }`}
                  >
                    <div className="whitespace-pre-wrap pr-5">{msg.content}</div>
                    <button
                      type="button"
                      onClick={() => handleRemoveMessage(msg.id)}
                      aria-label="Remove message from history"
                      title="Remove this message"
                      className={`absolute top-2.5 right-2.5 p-0.5 rounded opacity-60 sm:opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity ${
                        msg.role === 'user'
                          ? 'text-[#06120D]/70 hover:text-[#06120D]'
                          : 'text-slate-400 hover:text-rose-300'
                      }`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                    <div
                      className={`text-[10px] font-mono ${
                        msg.role === 'user' ? 'text-[#06120D]/70' : 'text-slate-500'
                      }`}
                    >
                      {new Date(msg.timestamp).toLocaleTimeString('en-US', {
                        hour: 'numeric',
                        minute: '2-digit',
                      })}
                      {msg.contextLabel ? ` · ${msg.contextLabel}` : ''}
                    </div>
                  </div>
                </div>
              ))}
              {sending && (
                <div className="flex justify-start">
                  <div className="rounded-2xl px-4 py-3 bg-[#0B1712] border border-white/10 text-xs text-emerald-300">
                    BreatheWise AI is analyzing {env?.location.name ?? 'conditions'}...
                  </div>
                </div>
              )}
              <div ref={bottomRef} />
            </>
          )}
        </div>

        {/* Clean wrapping follow-up chips when conversation active */}
        {messages.length > 0 && (
          <div className="px-4 py-2 border-t border-white/6 flex flex-wrap items-center gap-1.5 bg-[#08120E]/60">
            {STARTER_PROMPTS.slice(0, 3).map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => submitQuestion(q)}
                disabled={sending}
                className="px-2.5 py-1 rounded-lg bg-white/4 hover:bg-white/10 border border-white/8 text-[11px] text-slate-300 transition-colors disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>
        )}

        {error && (
          <div className="mx-4 my-2 rounded-xl border border-amber-500/35 bg-amber-950/35 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-200">
            <span>{error}</span>
            {failedPrompt && (
              <button
                type="button"
                onClick={() => submitQuestion(failedPrompt)}
                disabled={sending}
                className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/30 text-amber-100 font-medium inline-flex items-center gap-1 whitespace-nowrap"
              >
                <RotateCw className="w-3 h-3" />
                <span>Retry</span>
              </button>
            )}
          </div>
        )}

        {/* Composer */}
        <form onSubmit={handleFormSubmit} className="p-3.5 border-t border-white/8 bg-[#08120E] flex gap-2.5">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={`Ask BreatheWise AI in ${LANGUAGES.find((l) => l.id === language)?.label ?? 'English'}...`}
            className="min-w-0 flex-1 px-4 py-2.5 rounded-xl bg-[#0D1A15] border border-white/10 text-sm text-[#ECF3EF] placeholder:text-slate-500 focus:outline-none focus:border-emerald-500/60"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#06120D] font-semibold text-sm inline-flex items-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-50 transition-colors"
          >
            <Send className="w-4 h-4" />
            <span>Send</span>
          </button>
        </form>
      </div>
    </div>
  );
}
