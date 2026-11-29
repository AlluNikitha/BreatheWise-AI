import { AlertTriangle, CheckCircle2, Info, ShieldAlert } from 'lucide-react';
import { getUsAqiCategory } from '../utils/aqi';

interface AqiGaugeProps {
  usAqi: number | null;
  pm25: number | null;
}

export function AqiGauge({ usAqi, pm25 }: AqiGaugeProps) {
  const category = getUsAqiCategory(usAqi);
  const clamped = usAqi === null ? 0 : Math.max(0, Math.min(300, usAqi));
  const pct = clamped / 300;
  const radius = 78;
  const circumference = Math.PI * radius;
  const dashOffset = circumference * (1 - pct);

  const StatusIcon =
    usAqi === null
      ? Info
      : usAqi <= 100
      ? CheckCircle2
      : usAqi <= 150
      ? AlertTriangle
      : ShieldAlert;

  return (
    <div className="flex flex-col items-center justify-center py-2">
      <div className="relative w-56 h-32 flex items-end justify-center">
        <svg viewBox="0 0 200 115" className="w-full h-full overflow-visible" aria-hidden="true">
          <path
            d="M 22 100 A 78 78 0 0 1 178 100"
            fill="none"
            stroke="rgba(255,255,255,0.08)"
            strokeWidth="12"
            strokeLinecap="round"
          />
          <path
            d="M 22 100 A 78 78 0 0 1 178 100"
            fill="none"
            stroke={category.accentHex}
            strokeWidth="12"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={usAqi === null ? circumference : dashOffset}
            className="transition-all duration-700 ease-out"
          />
        </svg>

        <div className="absolute inset-x-0 bottom-1 flex flex-col items-center text-center">
          <span className="text-xs text-slate-400 tracking-wide">US AQI</span>
          <span className="text-4xl font-bold font-mono tabular-nums text-[#F2F7F4] leading-none mt-1">
            {usAqi !== null ? Math.round(usAqi) : 'N/A'}
          </span>
        </div>
      </div>

      <div className={`mt-3 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border ${category.surfaceTint}`}>
        <StatusIcon className={`w-4 h-4 shrink-0 ${category.textColor}`} />
        <span className={`text-sm font-semibold ${category.textColor}`}>{category.label}</span>
        <span className="text-xs text-slate-400 font-mono tabular-nums">({category.range})</span>
      </div>

      <p className="mt-2.5 text-xs text-slate-300 text-center max-w-xs leading-relaxed">
        {category.guidance}
      </p>

      <div className="mt-3 text-xs text-slate-400 font-mono tabular-nums">
        Fine PM2.5: {pm25 !== null ? `${pm25.toFixed(1)} µg/m³` : 'Unavailable'}
      </div>
    </div>
  );
}
