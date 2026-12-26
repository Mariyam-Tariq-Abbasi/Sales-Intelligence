import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChartTooltip, getChartColors } from '../components/ChartTooltip';
import { ChartCardSkeleton, EmptyState, ErrorState, KpiGridSkeleton } from '../components/StateViews';
import type { DashboardData } from '../types/dashboard';
import {
  formatFullDate,
  formatMonthLabel,
  formatNumber,
  formatPKR,
  formatPKRCompact,
  formatShortDate,
} from '../utils/format';

interface OverviewPageProps {
  data: DashboardData | null;
  loading: boolean;
  error: string | null;
  isDark: boolean;
  onRetry: () => void;
}

type MonthlyViewMode = 'combined' | 'bars' | 'trend';
type DailyWindow = 30 | 90;

function splitPKR(value: number): { prefix: string; amount: string } {
  const formatted = new Intl.NumberFormat('en-PK', {
    maximumFractionDigits: 0,
  }).format(value);
  return { prefix: 'PKR', amount: formatted };
}

export function OverviewPage({ data, loading, error, isDark, onRetry }: OverviewPageProps) {
  const [chartMode, setChartMode] = useState<MonthlyViewMode>('combined');
  const [dailyWindow, setDailyWindow] = useState<DailyWindow>(30);

  const colors = getChartColors(isDark);

  const insights = useMemo(() => {
    if (!data) return null;
    const profitMargin = data.kpis.revenue > 0 ? (data.kpis.profit / data.kpis.revenue) * 100 : null;
    const peakMonth =
      data.monthly.length > 0
        ? data.monthly.reduce((best, cur) => (cur.revenue > best.revenue ? cur : best), data.monthly[0])
        : null;
    const topRegion =
      data.region.length > 0
        ? [...data.region].sort((a, b) => b.revenue - a.revenue)[0]
        : null;
    const topProduct =
      data.product.length > 0
        ? [...data.product].sort((a, b) => b.revenue - a.revenue)[0]
        : null;
    return { profitMargin, peakMonth, topRegion, topProduct };
  }, [data]);

  const monthlyData = useMemo(() => {
    if (!data) return [];
    return data.monthly.map((m) => ({
      ...m,
      label: formatMonthLabel(m.month),
      marginPct: m.revenue > 0 ? (m.profit / m.revenue) * 100 : 0,
    }));
  }, [data]);

  const dailySeries = useMemo(() => {
    if (!data) return [];
    return data.recent_daily.slice(-dailyWindow);
  }, [data, dailyWindow]);

  const dailyAverage = useMemo(() => {
    if (dailySeries.length === 0) return null;
    return dailySeries.reduce((s, d) => s + d.revenue, 0) / dailySeries.length;
  }, [dailySeries]);

  const sortedRegions = useMemo(() => {
    if (!data) return [];
    return [...data.region].sort((a, b) => b.revenue - a.revenue);
  }, [data]);

  const sortedChannels = useMemo(() => {
    if (!data) return [];
    return [...data.channel].sort((a, b) => b.revenue - a.revenue);
  }, [data]);

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <KpiGridSkeleton />
        <ChartCardSkeleton heightClass="h-80" />
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="xl:col-span-7"><ChartCardSkeleton heightClass="h-60" /></div>
          <div className="xl:col-span-5"><ChartCardSkeleton heightClass="h-60" /></div>
        </div>
      </div>
    );
  }

  if (error && !data) {
    return <ErrorState title="Could not load overview" message={error} onRetry={onRetry} />;
  }

  if (!data || !insights) {
    return (
      <EmptyState
        title="No overview data"
        message="Sales metrics will appear once the dashboard webhook returns data."
        onRetry={onRetry}
      />
    );
  }

  const { kpis, data_end, data_age_days } = data;
  const revParts = splitPKR(kpis.revenue);
  const profParts = splitPKR(kpis.profit);
  const aovParts = splitPKR(kpis.avg_order_value);

  const regionTotal = sortedRegions.reduce((s, r) => s + r.revenue, 0);
  const channelTotal = sortedChannels.reduce((s, c) => s + c.revenue, 0);
  const maxRegionRev = sortedRegions[0]?.revenue ?? 1;

  return (
    <div className="space-y-6 animate-view-enter">
      {/* Header Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Executive Overview
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Consolidated revenue, profitability, and order performance in PKR.
          </p>
        </div>

        {data_end && (
          <div className="inline-flex w-fit items-center gap-2 rounded-md border border-slate-200 dark:border-slate-700/90 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
            <span>Data through</span>
            <span className="font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
              {data_end}
            </span>
            {typeof data_age_days === 'number' && Number.isFinite(data_age_days) && (
              <>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                <span className="tabular-nums text-slate-500 dark:text-slate-400">
                  {data_age_days === 0 ? 'Current' : `${data_age_days}d age`}
                </span>
              </>
            )}
          </div>
        )}
      </div>

      {/* KPI Cards */}
      <section aria-label="Key performance indicators" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Revenue Card with subtle real sparkline */}
        <div className="rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between transition-colors hover:border-slate-300 dark:hover:border-slate-700">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Revenue</span>
            <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
              {monthlyData.length} mo
            </span>
          </div>
          <div className="mt-2.5 flex items-baseline gap-1.5 flex-wrap">
            <span className="text-xs font-medium text-slate-400 dark:text-slate-500">{revParts.prefix}</span>
            <span className="font-mono text-[22px] sm:text-[26px] leading-none font-semibold tracking-tight tabular-nums text-slate-900 dark:text-slate-50">
              {revParts.amount}
            </span>
          </div>
          {monthlyData.length > 1 ? (
            <div className="mt-3 h-7 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={monthlyData}>
                  <Line
                    type="monotone"
                    dataKey="revenue"
                    stroke={colors.accent}
                    strokeWidth={1.75}
                    dot={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="mt-3 text-xs text-slate-500 dark:text-slate-400">
              {data_end ? `Through ${formatFullDate(data_end)}` : 'Gross revenue'}
            </div>
          )}
        </div>

        {/* Profit Card */}
        <div className="rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between transition-colors hover:border-slate-300 dark:hover:border-slate-700">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Profit</span>
            {insights.profitMargin !== null && (
              <span className="text-[11px] font-mono font-medium tabular-nums text-teal-700 dark:text-teal-400">
                {insights.profitMargin.toFixed(1)}% margin
              </span>
            )}
          </div>
          <div className="mt-2.5 flex items-baseline gap-1.5 flex-wrap">
            <span className="text-xs font-medium text-slate-400 dark:text-slate-500">{profParts.prefix}</span>
            <span className="font-mono text-[22px] sm:text-[26px] leading-none font-semibold tracking-tight tabular-nums text-slate-900 dark:text-slate-50">
              {profParts.amount}
            </span>
          </div>
          {insights.profitMargin !== null && (
            <div className="mt-3.5">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div
                  className="h-full rounded-full bg-teal-700 dark:bg-teal-400"
                  style={{ width: `${Math.min(100, Math.max(0, insights.profitMargin))}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Orders Card */}
        <div className="rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between transition-colors hover:border-slate-300 dark:hover:border-slate-700">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Orders</span>
            <span className="text-[11px] text-slate-400 dark:text-slate-500">Volume</span>
          </div>
          <div className="mt-2.5 font-mono text-[22px] sm:text-[26px] leading-none font-semibold tracking-tight tabular-nums text-slate-900 dark:text-slate-50">
            {formatNumber(kpis.orders)}
          </div>
          <div className="mt-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {monthlyData.length > 0
              ? `Avg ${formatNumber(Math.round(kpis.orders / monthlyData.length))} / month`
              : 'Completed orders'}
          </div>
        </div>

        {/* Avg Order Value Card */}
        <div className="rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between transition-colors hover:border-slate-300 dark:hover:border-slate-700">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Avg Order Value</span>
            <span className="text-[11px] text-slate-400 dark:text-slate-500">Per order</span>
          </div>
          <div className="mt-2.5 flex items-baseline gap-1.5 flex-wrap">
            <span className="text-xs font-medium text-slate-400 dark:text-slate-500">{aovParts.prefix}</span>
            <span className="font-mono text-[22px] sm:text-[26px] leading-none font-semibold tracking-tight tabular-nums text-slate-900 dark:text-slate-50">
              {aovParts.amount}
            </span>
          </div>
          <div className="mt-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {insights.profitMargin !== null
              ? `${formatPKR(Math.round(kpis.profit / Math.max(1, kpis.orders)))} profit / order`
              : 'Average basket size'}
          </div>
        </div>
      </section>

      {/* Executive Highlights Strip (hairline divided, zero nested cards) */}
      {(insights.peakMonth || insights.topRegion || insights.topProduct) && (
        <section
          aria-label="Period highlights"
          className="grid grid-cols-1 divide-y divide-slate-200/80 dark:divide-slate-800 rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 sm:grid-cols-3 sm:divide-x sm:divide-y-0"
        >
          {insights.peakMonth && (
            <div className="px-5 py-3.5">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Peak Month</div>
              <div className="mt-1 flex items-baseline justify-between gap-2">
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {formatMonthLabel(insights.peakMonth.month)}
                </span>
                <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                  {formatPKRCompact(insights.peakMonth.revenue)}
                </span>
              </div>
            </div>
          )}
          {insights.topRegion && (
            <div className="px-5 py-3.5">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Leading Region</div>
              <div className="mt-1 flex items-baseline justify-between gap-2">
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {insights.topRegion.name}
                </span>
                <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                  {formatPKRCompact(insights.topRegion.revenue)}
                </span>
              </div>
            </div>
          )}
          {insights.topProduct && (
            <div className="px-5 py-3.5">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Top Product</div>
              <div className="mt-1 flex items-baseline justify-between gap-2">
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {insights.topProduct.name}
                </span>
                <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
                  {formatPKRCompact(insights.topProduct.revenue)}
                </span>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Main Monthly Revenue & Profit Chart */}
      <section className="rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Monthly Revenue and Profit
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {monthlyData.length} months of historical sales performance across all channels.
            </p>
          </div>

          <div
            role="group"
            aria-label="Chart display mode"
            className="inline-flex w-fit items-center rounded-md border border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80 p-0.5"
          >
            {(['combined', 'bars', 'trend'] as MonthlyViewMode[]).map((mode) => {
              const active = chartMode === mode;
              const label = mode === 'combined' ? 'Combined' : mode === 'bars' ? 'Bars' : 'Trend';
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setChartMode(mode)}
                  aria-pressed={active}
                  className={`rounded-sm px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 dark:focus-visible:ring-teal-400 ${
                    active
                      ? 'bg-white dark:bg-slate-950 text-teal-800 dark:text-teal-300 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {monthlyData.length === 0 ? (
          <div className="mt-6 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
            No monthly breakdown records were returned.
          </div>
        ) : (
          <div className="mt-6 h-80 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              {chartMode === 'combined' ? (
                <ComposedChart data={monthlyData} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                  <CartesianGrid stroke={colors.grid} strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: colors.axisText, fontSize: 11 }}
                    axisLine={{ stroke: colors.grid }}
                    tickLine={false}
                    minTickGap={16}
                  />
                  <YAxis
                    tickFormatter={(v) => formatPKRCompact(Number(v))}
                    tick={{ fill: colors.axisText, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={78}
                  />
                  <Tooltip
                    cursor={{ fill: isDark ? 'rgba(148,163,184,0.06)' : 'rgba(15,23,42,0.035)' }}
                    content={
                      <ChartTooltip
                        valueType="pkr"
                        extraRow={(row) =>
                          typeof row.marginPct === 'number'
                            ? { label: 'Profit Margin', value: `${row.marginPct.toFixed(1)}%` }
                            : null
                        }
                      />
                    }
                  />
                  <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '12px' }} />
                  <Bar
                    dataKey="revenue"
                    name="Revenue"
                    fill={colors.accentBar}
                    radius={[3, 3, 0, 0]}
                    maxBarSize={28}
                  />
                  <Line
                    type="monotone"
                    dataKey="profit"
                    name="Profit"
                    stroke={colors.secondaryStrong}
                    strokeWidth={2.2}
                    dot={false}
                    activeDot={{ r: 4, fill: colors.secondaryStrong }}
                  />
                </ComposedChart>
              ) : chartMode === 'bars' ? (
                <BarChart data={monthlyData} margin={{ top: 8, right: 12, left: 4, bottom: 4 }} barGap={2}>
                  <CartesianGrid stroke={colors.grid} strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: colors.axisText, fontSize: 11 }}
                    axisLine={{ stroke: colors.grid }}
                    tickLine={false}
                    minTickGap={16}
                  />
                  <YAxis
                    tickFormatter={(v) => formatPKRCompact(Number(v))}
                    tick={{ fill: colors.axisText, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={78}
                  />
                  <Tooltip
                    cursor={{ fill: isDark ? 'rgba(148,163,184,0.06)' : 'rgba(15,23,42,0.035)' }}
                    content={
                      <ChartTooltip
                        valueType="pkr"
                        extraRow={(row) =>
                          typeof row.marginPct === 'number'
                            ? { label: 'Profit Margin', value: `${row.marginPct.toFixed(1)}%` }
                            : null
                        }
                      />
                    }
                  />
                  <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '12px' }} iconType="square" />
                  <Bar dataKey="revenue" name="Revenue" fill={colors.accent} radius={[2, 2, 0, 0]} maxBarSize={22} />
                  <Bar dataKey="profit" name="Profit" fill={colors.secondary} radius={[2, 2, 0, 0]} maxBarSize={22} />
                </BarChart>
              ) : (
                <AreaChart data={monthlyData} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                  <defs>
                    <linearGradient id="overviewMonthlyRevFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={colors.accent} stopOpacity={0.22} />
                      <stop offset="95%" stopColor={colors.accent} stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke={colors.grid} strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: colors.axisText, fontSize: 11 }}
                    axisLine={{ stroke: colors.grid }}
                    tickLine={false}
                    minTickGap={16}
                  />
                  <YAxis
                    tickFormatter={(v) => formatPKRCompact(Number(v))}
                    tick={{ fill: colors.axisText, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={78}
                  />
                  <Tooltip
                    content={
                      <ChartTooltip
                        valueType="pkr"
                        extraRow={(row) =>
                          typeof row.marginPct === 'number'
                            ? { label: 'Profit Margin', value: `${row.marginPct.toFixed(1)}%` }
                            : null
                        }
                      />
                    }
                  />
                  <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '12px' }} />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    name="Revenue"
                    stroke={colors.accent}
                    strokeWidth={2.2}
                    fill="url(#overviewMonthlyRevFill)"
                    activeDot={{ r: 4, fill: colors.accent }}
                  />
                  <Line
                    type="monotone"
                    dataKey="profit"
                    name="Profit"
                    stroke={colors.secondaryStrong}
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 4, fill: colors.secondaryStrong }}
                  />
                </AreaChart>
              )}
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Bottom 2-Column Executive Split */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-stretch">
        {dailySeries.length > 0 && (
          <section className="xl:col-span-7 flex flex-col rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Recent Daily Revenue
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Daily revenue vs. period average
                  {dailyAverage !== null ? ` (${formatPKRCompact(dailyAverage)}/day)` : ''}.
                </p>
              </div>
              <div
                role="group"
                aria-label="Recent daily window"
                className="inline-flex w-fit items-center rounded-md border border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80 p-0.5"
              >
                {([30, 90] as DailyWindow[]).map((w) => {
                  const active = dailyWindow === w;
                  return (
                    <button
                      key={w}
                      type="button"
                      onClick={() => setDailyWindow(w)}
                      aria-pressed={active}
                      className={`rounded-sm px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-white dark:bg-slate-950 text-teal-800 dark:text-teal-300 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      {w}d
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-5 h-60 flex-1 min-h-[220px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dailySeries} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                  <defs>
                    <linearGradient id="overviewDailyFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={colors.accent} stopOpacity={0.2} />
                      <stop offset="95%" stopColor={colors.accent} stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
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
                    width={76}
                  />
                  <Tooltip content={<ChartTooltip valueType="pkr" labelFormatter={formatFullDate} />} />
                  {dailyAverage !== null && (
                    <ReferenceLine
                      y={dailyAverage}
                      stroke={colors.muted}
                      strokeDasharray="4 4"
                      strokeWidth={1.2}
                    />
                  )}
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    name="Daily Revenue"
                    stroke={colors.accent}
                    strokeWidth={2}
                    fill="url(#overviewDailyFill)"
                    activeDot={{ r: 4, fill: colors.accent }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>
        )}

        <section className="xl:col-span-5 flex flex-col justify-between rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Regional &amp; Channel Mix
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Revenue share by region and sales channel.
            </p>

            <div className="mt-5 space-y-3.5">
              {sortedRegions.map((reg) => {
                const pct = regionTotal > 0 ? (reg.revenue / regionTotal) * 100 : 0;
                const widthPct = maxRegionRev > 0 ? (reg.revenue / maxRegionRev) * 100 : 0;
                return (
                  <div key={reg.name} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-3 text-xs">
                      <span className="font-medium text-slate-800 dark:text-slate-200">{reg.name}</span>
                      <span className="flex items-baseline gap-2 font-mono tabular-nums whitespace-nowrap">
                        <span className="text-slate-900 dark:text-slate-100">{formatPKRCompact(reg.revenue)}</span>
                        <span className="text-slate-400 dark:text-slate-500">{pct.toFixed(1)}%</span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-teal-700/85 dark:bg-teal-400/85"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {sortedChannels.length > 0 && (
            <div className="mt-6 border-t border-slate-100 dark:border-slate-800 pt-4">
              <div className="mb-2.5 flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                <span>Channel Split</span>
                <span className="font-mono tabular-nums">{formatPKRCompact(channelTotal)}</span>
              </div>
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                {sortedChannels.map((ch, idx) => {
                  const pct = channelTotal > 0 ? (ch.revenue / channelTotal) * 100 : 0;
                  return (
                    <div
                      key={ch.name}
                      style={{
                        width: `${pct}%`,
                        backgroundColor: colors.piePalette[idx % colors.piePalette.length],
                      }}
                      title={`${ch.name}: ${pct.toFixed(1)}%`}
                    />
                  );
                })}
              </div>
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3">
                {sortedChannels.map((ch, idx) => {
                  const pct = channelTotal > 0 ? (ch.revenue / channelTotal) * 100 : 0;
                  return (
                    <div key={ch.name} className="flex items-center gap-2 text-xs">
                      <span
                        className="h-2 w-2 rounded-xs shrink-0"
                        style={{ backgroundColor: colors.piePalette[idx % colors.piePalette.length] }}
                        aria-hidden="true"
                      />
                      <span className="text-slate-600 dark:text-slate-400">{ch.name}</span>
                      <span className="font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
                        {pct.toFixed(1)}%
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
