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
import { ChartTooltip, getChartColors } from '../components/ChartTooltip';
import { ChartCardSkeleton, EmptyState, ErrorState, KpiGridSkeleton } from '../components/StateViews';
import type { DashboardData } from '../types/dashboard';
import { formatPKR, formatPKRCompact, formatPercent } from '../utils/format';

interface ModelPageProps {
  data: DashboardData | null;
  loading: boolean;
  error: string | null;
  isDark: boolean;
  onRetry: () => void;
}

export function ModelPage({ data, loading, error, isDark, onRetry }: ModelPageProps) {
  if (loading && !data) {
    return (
      <div className="space-y-6">
        <KpiGridSkeleton />
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <ChartCardSkeleton heightClass="h-64" />
          <ChartCardSkeleton heightClass="h-64" />
        </div>
      </div>
    );
  }

  if (error && !data) {
    return <ErrorState title="Could not load model metrics" message={error} onRetry={onRetry} />;
  }

  if (!data || !data.metrics || Object.keys(data.metrics).length === 0) {
    return (
      <EmptyState
        title="No model metrics available"
        message="Ridge versus baseline evaluation metrics will appear here once returned by the server."
        onRetry={onRetry}
      />
    );
  }

  const colors = getChartColors(isDark);
  const horizons = Object.keys(data.metrics).sort((a, b) => Number(a) - Number(b));

  const maeChartData = horizons.map((h) => ({
    name: `${h}-Day`,
    ridge: data.metrics[h].ridge.mae,
    baseline: data.metrics[h].baseline.mae,
    reductionPct:
      data.metrics[h].baseline.mae > 0
        ? ((data.metrics[h].baseline.mae - data.metrics[h].ridge.mae) / data.metrics[h].baseline.mae) * 100
        : 0,
  }));

  const wapeChartData = horizons.map((h) => ({
    name: `${h}-Day`,
    ridge: data.metrics[h].ridge.wape,
    baseline: data.metrics[h].baseline.wape,
    deltaPts: (data.metrics[h].baseline.wape - data.metrics[h].ridge.wape) * 100,
  }));

  const bestHorizonSummary = maeChartData
    .map((m) => `${m.name}: ${m.reductionPct >= 0 ? `${m.reductionPct.toFixed(1)}% lower MAE` : `${Math.abs(m.reductionPct).toFixed(1)}% higher MAE`}`)
    .join(' · ');

  return (
    <div className="space-y-6 animate-view-enter">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Model Performance
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Accuracy comparison between Ridge regression and the baseline benchmark. Lower values indicate better accuracy.
          </p>
        </div>
      </div>

      {/* Executive Summary Banner (clean flat surface, zero thick left border) */}
      <section className="rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-4 sm:px-6 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="text-xs font-medium text-teal-700 dark:text-teal-400">Summary</div>
          <p className="mt-1 text-sm text-slate-800 dark:text-slate-200">
            Across evaluated forecast horizons, the Ridge model is benchmarked directly against the baseline.
          </p>
        </div>
        <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
          {bestHorizonSummary}
        </div>
      </section>

      {/* Horizon Comparison Cards with direct visual bars */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {horizons.map((horizon) => {
          const score = data.metrics[horizon];
          const maeDelta = score.baseline.mae - score.ridge.mae;
          const maePctGain = score.baseline.mae > 0 ? (maeDelta / score.baseline.mae) * 100 : 0;
          const wapeDeltaPts = (score.baseline.wape - score.ridge.wape) * 100;
          const maxMae = Math.max(score.ridge.mae, score.baseline.mae, 1);
          const maxWape = Math.max(score.ridge.wape, score.baseline.wape, 0.0001);

          return (
            <section
              key={horizon}
              className="rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3.5">
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {horizon}-Day Forecast Horizon
                </h3>
                <span className="font-mono text-xs font-medium tabular-nums text-teal-700 dark:text-teal-400">
                  {maePctGain > 0
                    ? `${maePctGain.toFixed(1)}% error reduction`
                    : maePctGain < 0
                      ? `${Math.abs(maePctGain).toFixed(1)}% higher error`
                      : 'Matched baseline'}
                </span>
              </div>

              {/* MAE comparison */}
              <div className="space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Mean Absolute Error (MAE)
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {maeDelta > 0
                      ? `${formatPKR(maeDelta)} lower with Ridge`
                      : maeDelta < 0
                        ? `${formatPKR(Math.abs(maeDelta))} lower with Baseline`
                        : 'Equal'}
                  </span>
                </div>

                <div className="space-y-2">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-teal-800 dark:text-teal-300">Ridge</span>
                      <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                        {formatPKR(score.ridge.mae)}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-teal-700 dark:bg-teal-400"
                        style={{ width: `${(score.ridge.mae / maxMae) * 100}%` }}
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-500 dark:text-slate-400">Baseline</span>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {formatPKR(score.baseline.mae)}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-slate-400 dark:bg-slate-600"
                        style={{ width: `${(score.baseline.mae / maxMae) * 100}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* WAPE comparison */}
              <div className="space-y-3 border-t border-slate-100 dark:border-slate-800 pt-4">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Weighted Absolute Percentage Error (WAPE)
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {wapeDeltaPts > 0
                      ? `${wapeDeltaPts.toFixed(1)} pts lower`
                      : wapeDeltaPts < 0
                        ? `${Math.abs(wapeDeltaPts).toFixed(1)} pts higher`
                        : 'Equal'}
                  </span>
                </div>

                <div className="space-y-2">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-teal-800 dark:text-teal-300">Ridge</span>
                      <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                        {formatPercent(score.ridge.wape, 1)}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-teal-700 dark:bg-teal-400"
                        style={{ width: `${(score.ridge.wape / maxWape) * 100}%` }}
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-500 dark:text-slate-400">Baseline</span>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {formatPercent(score.baseline.wape, 1)}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-slate-400 dark:bg-slate-600"
                        style={{ width: `${(score.baseline.wape / maxWape) * 100}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </section>
          );
        })}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">MAE Comparison (PKR)</h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Average absolute forecast miss per day. Lower bars are better.
          </p>
          <div className="mt-5 h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={maeChartData} margin={{ top: 8, right: 12, left: 4, bottom: 4 }} barGap={6}>
                <CartesianGrid stroke={colors.grid} strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: colors.axisText, fontSize: 12 }}
                  axisLine={{ stroke: colors.grid }}
                  tickLine={false}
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
                        typeof row.reductionPct === 'number'
                          ? {
                              label: 'Ridge vs Baseline',
                              value: `${row.reductionPct >= 0 ? '-' : '+'}${Math.abs(row.reductionPct).toFixed(1)}% error`,
                            }
                          : null
                      }
                    />
                  }
                />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} iconType="square" />
                <Bar dataKey="ridge" name="Ridge" fill={colors.accent} radius={[3, 3, 0, 0]} maxBarSize={44} />
                <Bar dataKey="baseline" name="Baseline" fill={colors.secondary} radius={[3, 3, 0, 0]} maxBarSize={44} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">WAPE Comparison (%)</h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Total error divided by total actual revenue. Lower bars are better.
          </p>
          <div className="mt-5 h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={wapeChartData} margin={{ top: 8, right: 12, left: 4, bottom: 4 }} barGap={6}>
                <CartesianGrid stroke={colors.grid} strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: colors.axisText, fontSize: 12 }}
                  axisLine={{ stroke: colors.grid }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v) => formatPercent(Number(v), 0)}
                  tick={{ fill: colors.axisText, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={56}
                />
                <Tooltip
                  cursor={{ fill: isDark ? 'rgba(148,163,184,0.06)' : 'rgba(15,23,42,0.035)' }}
                  content={
                    <ChartTooltip
                      valueType="percent"
                      extraRow={(row) =>
                        typeof row.deltaPts === 'number'
                          ? {
                              label: 'Ridge vs Baseline',
                              value: `${row.deltaPts >= 0 ? '-' : '+'}${Math.abs(row.deltaPts).toFixed(1)} pts`,
                            }
                          : null
                      }
                    />
                  }
                />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} iconType="square" />
                <Bar dataKey="ridge" name="Ridge" fill={colors.accent} radius={[3, 3, 0, 0]} maxBarSize={44} />
                <Bar dataKey="baseline" name="Baseline" fill={colors.secondary} radius={[3, 3, 0, 0]} maxBarSize={44} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Plain-language guide */}
      <section className="rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          How to Read These Metrics
        </h3>
        <div className="mt-4 grid grid-cols-1 gap-x-8 gap-y-5 md:grid-cols-2">
          <div>
            <h4 className="text-sm font-medium text-slate-900 dark:text-slate-100">
              MAE (Mean Absolute Error)
            </h4>
            <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Measures the typical daily forecast miss in PKR regardless of direction.
              A lower MAE means daily predictions stay closer to realized revenue on average.
            </p>
          </div>
          <div>
            <h4 className="text-sm font-medium text-slate-900 dark:text-slate-100">
              WAPE (Weighted Absolute Percentage Error)
            </h4>
            <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Divides total absolute forecast error by total actual revenue, shown as a percentage.
              It stays reliable even when some days have much smaller volume than others.
            </p>
          </div>
          <div>
            <h4 className="text-sm font-medium text-slate-900 dark:text-slate-100">
              Ridge Regression vs. Baseline
            </h4>
            <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              The baseline provides a simple benchmark based on recent historical levels.
              Ridge regression combines lagged sales patterns with regularization to avoid overfitting noise.
            </p>
          </div>
          <div>
            <h4 className="text-sm font-medium text-slate-900 dark:text-slate-100">
              Picking a Forecast Horizon
            </h4>
            <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Use 7-day forecasts for immediate pacing, staffing, and inventory decisions.
              Use 30-day forecasts for monthly targets and cash planning while referencing the low–high range.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
