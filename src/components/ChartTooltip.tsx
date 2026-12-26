import { formatNumber, formatPKR, formatPercent } from '../utils/format';

export interface ChartColors {
  accent: string;
  accentSoft: string;
  accentBar: string;
  secondary: string;
  secondaryStrong: string;
  muted: string;
  grid: string;
  axisText: string;
  bandFill: string;
  piePalette: string[];
}

export function getChartColors(isDark: boolean): ChartColors {
  if (isDark) {
    return {
      accent: '#2dd4bf',
      accentSoft: '#14b8a6',
      accentBar: 'rgba(45, 212, 191, 0.72)',
      secondary: '#94a3b8',
      secondaryStrong: '#cbd5e1',
      muted: '#64748b',
      grid: '#1e293b',
      axisText: '#94a3b8',
      bandFill: 'rgba(45, 212, 191, 0.16)',
      piePalette: ['#2dd4bf', '#64748b', '#94a3b8', '#475569', '#0f766e', '#cbd5e1'],
    };
  }
  return {
    accent: '#0f766e',
    accentSoft: '#14b8a6',
    accentBar: 'rgba(15, 118, 110, 0.82)',
    secondary: '#64748b',
    secondaryStrong: '#334155',
    muted: '#94a3b8',
    grid: '#e2e8f0',
    axisText: '#64748b',
    bandFill: 'rgba(15, 118, 110, 0.14)',
    piePalette: ['#0f766e', '#64748b', '#94a3b8', '#14b8a6', '#475569', '#cbd5e1'],
  };
}

interface TooltipPayloadItem {
  name?: string;
  value?: number | string;
  color?: string;
  dataKey?: string;
  payload?: Record<string, unknown>;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string;
  valueType?: 'pkr' | 'number' | 'percent';
  labelFormatter?: (label: string) => string;
  extraRow?: (payload: Record<string, unknown>) => { label: string; value: string } | null;
}

export function ChartTooltip({
  active,
  payload,
  label,
  valueType = 'pkr',
  labelFormatter,
  extraRow,
}: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;

  const formatValue = (val: number | string | undefined) => {
    const num = typeof val === 'number' ? val : Number(val);
    if (!Number.isFinite(num)) return '—';
    if (valueType === 'percent') return formatPercent(num, 2);
    if (valueType === 'number') return formatNumber(num);
    return formatPKR(num);
  };

  const extra = extraRow && payload[0]?.payload ? extraRow(payload[0].payload) : null;

  return (
    <div className="min-w-[180px] rounded-md border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 px-3.5 py-2.5 shadow-md backdrop-blur-xs">
      {label !== undefined && label !== '' && (
        <div className="mb-2 border-b border-slate-100 dark:border-slate-800 pb-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100">
          {labelFormatter ? labelFormatter(String(label)) : String(label)}
        </div>
      )}
      <div className="space-y-1.5">
        {payload.map((entry, idx) => (
          <div key={`${entry.dataKey ?? entry.name ?? idx}`} className="flex items-center justify-between gap-5 text-xs">
            <span className="flex items-center gap-2 text-slate-600 dark:text-slate-400">
              <span
                className="inline-block h-2 w-2 rounded-xs shrink-0"
                style={{ backgroundColor: entry.color || '#0f766e' }}
                aria-hidden="true"
              />
              <span>{entry.name}</span>
            </span>
            <span className="font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
              {formatValue(entry.value)}
            </span>
          </div>
        ))}
        {extra && (
          <div className="flex items-center justify-between gap-5 border-t border-slate-100 dark:border-slate-800 pt-1.5 text-xs">
            <span className="text-slate-500 dark:text-slate-400">{extra.label}</span>
            <span className="font-mono font-medium tabular-nums text-teal-700 dark:text-teal-300">
              {extra.value}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
