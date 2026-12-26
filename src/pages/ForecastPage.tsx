import { Download } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getChartColors } from '../components/ChartTooltip';
import { ChartCardSkeleton, EmptyState, ErrorState, TableSkeleton } from '../components/StateViews';
import type { DashboardData, ForecastDays } from '../types/dashboard';
import {
  downloadForecastCsv,
  formatFullDate,
  formatPKR,
  formatPKRCompact,
  formatShortDate,
} from '../utils/format';

interface ForecastPageProps {
  data: DashboardData | null;
  days: ForecastDays;
  onChangeDays: (days: ForecastDays) => void;
  loading: boolean;
  error: string | null;
  isDark: boolean;
  onRetry: () => void;
}

const DAY_OPTIONS: ForecastDays[] = [7, 14, 30];
const HISTORY_OPTIONS: Array<30 | 60 | 90> = [30, 60, 90];

interface ChartRow {
  date: string;
  actual?: number;
  forecast?: number;
  low?: number;
  high?: number;
  bandBase?: number;
  bandWidth?: number;
}

interface ForecastTooltipPayloadItem {
  payload?: ChartRow;
}

function ForecastTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: ForecastTooltipPayloadItem[];
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="min-w-[210px] rounded-md border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 px-3.5 py-2.5 shadow-md backdrop-blur-xs text-xs">
      <div className="mb-2 border-b border-slate-100 dark:border-slate-800 pb-1.5 font-semibold text-slate-800 dark:text-slate-100">
        {formatFullDate(label)}
      </div>
      <div className="space-y-1.5">
        {row.actual !== undefined && (
          <div className="flex items-center justify-between gap-5">
            <span className="text-slate-600 dark:text-slate-400">Actual</span>
            <span className="font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
              {formatPKR(row.actual)}
            </span>
          </div>
        )}
        {row.forecast !== undefined && row.low !== undefined && (
          <div className="flex items-center justify-between gap-5">
            <span className="text-teal-700 dark:text-teal-400">Forecast</span>
            <span className="font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
              {formatPKR(row.forecast)}
            </span>
          </div>
        )}
        {row.low !== undefined && row.high !== undefined && (
          <div className="flex items-center justify-between gap-5 border-t border-slate-100 dark:border-slate-800 pt-1.5">
            <span className="text-slate-500 dark:text-slate-400">Band</span>
            <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
              {formatPKRCompact(row.low)} – {formatPKRCompact(row.high)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export function ForecastPage({
  data,
  days,
  onChangeDays,
  loading,
  error,
  isDark,
  onRetry,
}: ForecastPageProps) {
  const [historyDays, setHistoryDays] = useState<30 | 60 | 90>(90);
  const colors = getChartColors(isDark);

  const chartData = useMemo<ChartRow[]>(() => {
    if (!data) return [];
    const recentSlice = data.recent_daily.slice(-historyDays);
    const forecast = data.forecast;
    const rows: ChartRow[] = recentSlice.map((pt, idx) => {
      const isLast = idx === recentSlice.length - 1;
      return {
        date: pt.date,
        actual: pt.revenue,
        ...(isLast && forecast.length > 0 ? { forecast: pt.revenue } : {}),
      };
    });

    for (const pt of forecast) {
      const safeLow = Math.min(pt.low, pt.high);
      const safeHigh = Math.max(pt.low, pt.high);
      rows.push({
        date: pt.date,
        forecast: pt.revenue,
        low: safeLow,
        high: safeHigh,
        bandBase: safeLow,
        bandWidth: Math.max(0, safeHigh - safeLow),
      });
    }
    return rows;
  }, [data, historyDays]);

  const splitDate = useMemo(() => {
    if (!data || data.recent_daily.length === 0) return undefined;
    return data.recent_daily[data.recent_daily.length - 1]?.date;
  }, [data]);

  const forecastSummary = useMemo(() => {
    if (!data || data.forecast.length === 0) return null;
    const summed = data.forecast.reduce((s, r) => s + r.revenue, 0);
    const totalLow = data.forecast.reduce((s, r) => s + Math.min(r.low, r.high), 0);
    const totalHigh = data.forecast.reduce((s, r) => s + Math.max(r.low, r.high), 0);
    const totalProjected =
      typeof data.total_revenue === 'number' && Number.isFinite(data.total_revenue)
        ? data.total_revenue
        : summed;

    const priorActualSlice = data.recent_daily.slice(-days);
    const hasComparablePrior = priorActualSlice.length === days && days > 0;
    const priorTotal = hasComparablePrior
      ? priorActualSlice.reduce((s, r) => s + r.revenue, 0)
      : null;
    const deltaPct =
      priorTotal !== null && priorTotal > 0
        ? ((totalProjected - priorTotal) / priorTotal) * 100
        : null;

    return {
      totalProjected,
      totalLow,
      totalHigh,
      dailyAverage: summed / data.forecast.length,
      priorTotal,
      deltaPct,
    };
  }, [data, days]);

  return (
    <div className="space-y-6 animate-view-enter">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Revenue Forecast
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Actual daily sales alongside the {days}-day projection and low–high confidence band.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            role="group"
            aria-label="Forecast horizon"
            className="inline-flex items-center rounded-md border border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80 p-0.5"
          >
            {DAY_OPTIONS.map((option) => {
              const active = option === days;
              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => onChangeDays(option)}
                  aria-pressed={active}
                  className={`rounded-sm px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 dark:focus-visible:ring-teal-400 ${
                    active
                      ? 'bg-white dark:bg-slate-950 text-teal-800 dark:text-teal-300 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {option} days
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={!data || data.forecast.length === 0}
            onClick={() => data && downloadForecastCsv(data.forecast, days)}
            className="inline-flex items-center gap-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 dark:focus-visible:ring-teal-400"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download CSV</span>
          </button>
        </div>
      </div>

      {loading && !data ? (
        <div className="space-y-6">
          <ChartCardSkeleton heightClass="h-80" />
          <TableSkeleton rows={7} />
        </div>
      ) : error && !data ? (
        <ErrorState title="Could not load forecast" message={error} onRetry={onRetry} />
      ) : !data || data.forecast.length === 0 ? (
        <EmptyState
          title="No forecast data"
          message="No forecast points were returned for the selected horizon."
          onRetry={onRetry}
        />
      ) : (
        <>
          {forecastSummary && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Projected {days}-Day Total
                </div>
                <div className="mt-2.5 flex items-baseline gap-1.5 flex-wrap">
                  <span className="text-xs font-medium text-slate-400 dark:text-slate-500">PKR</span>
                  <span className="font-mono text-2xl leading-none font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                    {new Intl.NumberFormat('en-PK', { maximumFractionDigits: 0 }).format(
                      forecastSummary.totalProjected,
                    )}
                  </span>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Projected Daily Average
                </div>
                <div className="mt-2.5 flex items-baseline gap-1.5 flex-wrap">
                  <span className="text-xs font-medium text-slate-400 dark:text-slate-500">PKR</span>
                  <span className="font-mono text-2xl leading-none font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                    {new Intl.NumberFormat('en-PK', { maximumFractionDigits: 0 }).format(
                      forecastSummary.dailyAverage,
                    )}
                  </span>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Low–High Cumulative Band
                </div>
                <div className="mt-2.5 font-mono text-lg leading-tight font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                  {formatPKRCompact(forecastSummary.totalLow)} – {formatPKRCompact(forecastSummary.totalHigh)}
                </div>
              </div>

              <div className="rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  vs. Prior {days} Actual Days
                </div>
                <div className="mt-2.5 font-mono text-2xl leading-none font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                  {forecastSummary.deltaPct !== null
                    ? `${forecastSummary.deltaPct >= 0 ? '+' : ''}${forecastSummary.deltaPct.toFixed(1)}%`
                    : '—'}
                </div>
                {forecastSummary.priorTotal !== null && (
                  <div className="mt-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    Prior: {formatPKRCompact(forecastSummary.priorTotal)}
                  </div>
                )}
              </div>
            </div>
          )}

          <section
            className={`rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 transition-opacity ${
              loading ? 'opacity-70' : 'opacity-100'
            }`}
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Actual vs. Forecast Revenue
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Vertical marker separates historical actuals from the {days}-day projection band.
                </p>
              </div>

              <div className="flex items-center gap-3">
                {loading && (
                  <span className="text-xs text-teal-700 dark:text-teal-400 whitespace-nowrap">
                    Updating…
                  </span>
                )}
                <div
                  role="group"
                  aria-label="Actual history window"
                  className="inline-flex items-center rounded-md border border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80 p-0.5"
                >
                  {HISTORY_OPTIONS.map((w) => {
                    const active = historyDays === w;
                    return (
                      <button
                        key={w}
                        type="button"
                        onClick={() => setHistoryDays(w)}
                        aria-pressed={active}
                        className={`rounded-sm px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-white dark:bg-slate-950 text-teal-800 dark:text-teal-300 shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                        }`}
                      >
                        Last {w}d
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="mt-6 h-[340px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData} margin={{ top: 14, right: 16, left: 4, bottom: 4 }}>
                  <CartesianGrid stroke={colors.grid} strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tickFormatter={formatShortDate}
                    tick={{ fill: colors.axisText, fontSize: 11 }}
                    axisLine={{ stroke: colors.grid }}
                    tickLine={false}
                    minTickGap={30}
                  />
                  <YAxis
                    tickFormatter={(v) => formatPKRCompact(Number(v))}
                    tick={{ fill: colors.axisText, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={78}
                  />
                  <Tooltip content={<ForecastTooltip />} />
                  <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '12px' }} />

                  {splitDate && (
                    <ReferenceLine
                      x={splitDate}
                      stroke={colors.muted}
                      strokeDasharray="3 3"
                      label={{
                        value: 'Forecast start',
                        position: 'insideTopRight',
                        fill: colors.axisText,
                        fontSize: 10,
                        offset: 6,
                      }}
                    />
                  )}

                  <Area
                    type="monotone"
                    dataKey="bandBase"
                    stackId="band"
                    stroke="none"
                    fill="transparent"
                    legendType="none"
                    isAnimationActive={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="bandWidth"
                    name="Low–High Band"
                    stackId="band"
                    stroke="none"
                    fill={colors.bandFill}
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="actual"
                    name={`Actual (${historyDays}d)`}
                    stroke={colors.secondaryStrong}
                    strokeWidth={1.85}
                    dot={false}
                    activeDot={{ r: 4, fill: colors.secondaryStrong }}
                  />
                  <Line
                    type="monotone"
                    dataKey="forecast"
                    name={`Forecast (${days}d)`}
                    stroke={colors.accent}
                    strokeWidth={2.25}
                    strokeDasharray="5 4"
                    dot={days <= 14 ? { r: 2.5, fill: colors.accent } : false}
                    activeDot={{ r: 4.5, fill: colors.accent }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="flex flex-col gap-2 border-b border-slate-200/80 dark:border-slate-800 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Daily Forecast Schedule ({days} days)
              </h3>
              {forecastSummary && (
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  Total: {formatPKR(forecastSummary.totalProjected)}
                </span>
              )}
            </div>
            <div className="overflow-x-auto max-h-[440px]">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 z-10">
                  <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="px-5 py-2.5">Date</th>
                    <th className="px-5 py-2.5 text-right">Projected Revenue</th>
                    <th className="px-5 py-2.5 text-right">Low</th>
                    <th className="px-5 py-2.5 text-right">High</th>
                    <th className="px-5 py-2.5 text-right">Spread (±)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {data.forecast.map((row) => {
                    const low = Math.min(row.low, row.high);
                    const high = Math.max(row.low, row.high);
                    const halfSpread = (high - low) / 2;
                    return (
                      <tr key={row.date} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="px-5 py-2.5 font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {row.date}
                        </td>
                        <td className="px-5 py-2.5 text-right font-mono font-medium tabular-nums text-teal-800 dark:text-teal-300 whitespace-nowrap">
                          {formatPKR(row.revenue)}
                        </td>
                        <td className="px-5 py-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {formatPKR(low)}
                        </td>
                        <td className="px-5 py-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {formatPKR(high)}
                        </td>
                        <td className="px-5 py-2.5 text-right font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          ±{formatPKR(halfSpread)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                {forecastSummary && (
                  <tfoot className="sticky bottom-0 z-10">
                    <tr className="border-t border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/95 font-medium">
                      <td className="px-5 py-3 text-slate-900 dark:text-slate-100">Total</td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-50 whitespace-nowrap">
                        {formatPKR(forecastSummary.totalProjected)}
                      </td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {formatPKR(forecastSummary.totalLow)}
                      </td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {formatPKR(forecastSummary.totalHigh)}
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-xs tabular-nums text-slate-500 dark:text-slate-300 whitespace-nowrap">
                        ±{formatPKR((forecastSummary.totalHigh - forecastSummary.totalLow) / 2)}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
