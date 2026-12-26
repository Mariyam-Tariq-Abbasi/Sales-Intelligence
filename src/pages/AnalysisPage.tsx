import { ArrowDown, ArrowUp, ArrowUpDown, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChartTooltip, getChartColors } from '../components/ChartTooltip';
import { ChartCardSkeleton, EmptyState, ErrorState, TableSkeleton } from '../components/StateViews';
import type { DashboardData, NameRevenueItem } from '../types/dashboard';
import { formatPKR, formatPKRCompact } from '../utils/format';

interface AnalysisPageProps {
  data: DashboardData | null;
  loading: boolean;
  error: string | null;
  isDark: boolean;
  onRetry: () => void;
}

type SortKey = 'name' | 'revenue' | 'share';
type SortDir = 'asc' | 'desc';
type DimensionFilter = 'all' | 'region' | 'category' | 'product' | 'channel';

const FILTER_OPTIONS: Array<{ id: DimensionFilter; label: string }> = [
  { id: 'all', label: 'All views' },
  { id: 'region', label: 'Region' },
  { id: 'category', label: 'Category' },
  { id: 'product', label: 'Product' },
  { id: 'channel', label: 'Channel' },
];

interface SortableTableProps {
  title: string;
  labelColumn: string;
  items: NameRevenueItem[];
}

function SortableBreakdownTable({ title, labelColumn, items }: SortableTableProps) {
  const [sortKey, setSortKey] = useState<SortKey>('revenue');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [query, setQuery] = useState('');

  const total = useMemo(() => items.reduce((sum, item) => sum + item.revenue, 0), [items]);
  const maxRevenue = useMemo(() => items.reduce((m, item) => Math.max(m, item.revenue), 0), [items]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const enriched = items
      .filter((item) => !q || item.name.toLowerCase().includes(q))
      .map((item) => ({
        ...item,
        share: total > 0 ? item.revenue / total : 0,
        relativeWidth: maxRevenue > 0 ? (item.revenue / maxRevenue) * 100 : 0,
      }));
    enriched.sort((a, b) => {
      const mult = sortDir === 'asc' ? 1 : -1;
      if (sortKey === 'name') {
        return a.name.localeCompare(b.name) * mult;
      }
      return (a[sortKey] - b[sortKey]) * mult;
    });
    return enriched;
  }, [items, maxRevenue, query, sortDir, sortKey, total]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'name' ? 'asc' : 'desc');
    }
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) return <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />;
    return sortDir === 'asc' ? (
      <ArrowUp className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" aria-hidden="true" />
    ) : (
      <ArrowDown className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" aria-hidden="true" />
    );
  };

  return (
    <div className="rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800 px-5 py-3.5">
        <div className="flex items-baseline gap-2.5">
          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h4>
          <span className="text-xs font-mono tabular-nums text-slate-400 dark:text-slate-500">
            {rows.length}
          </span>
        </div>
        {items.length > 4 && (
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Filter ${labelColumn.toLowerCase()}…`}
              aria-label={`Filter ${title}`}
              className="w-40 sm:w-48 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 pl-8 pr-2.5 py-1 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-teal-600 dark:focus:border-teal-400 focus:outline-none focus:ring-1 focus:ring-teal-600 dark:focus:ring-teal-400"
            />
          </div>
        )}
      </div>

      {rows.length === 0 ? (
        <div className="px-5 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
          {query ? 'No matching items found.' : 'No records available.'}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="px-5 py-2.5">
                  <button
                    type="button"
                    onClick={() => toggleSort('name')}
                    className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap"
                  >
                    <span>{labelColumn}</span>
                    {renderSortIcon('name')}
                  </button>
                </th>
                <th className="px-5 py-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('revenue')}
                    className="inline-flex items-center justify-end gap-1.5 hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap"
                  >
                    <span>Revenue</span>
                    {renderSortIcon('revenue')}
                  </button>
                </th>
                <th className="px-5 py-2.5 text-right w-36">
                  <button
                    type="button"
                    onClick={() => toggleSort('share')}
                    className="inline-flex items-center justify-end gap-1.5 hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap"
                  >
                    <span>Share</span>
                    {renderSortIcon('share')}
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {rows.map((row) => (
                <tr
                  key={row.name}
                  className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <td className="px-5 py-2.5 font-medium text-slate-900 dark:text-slate-100">
                    {row.name}
                  </td>
                  <td className="px-5 py-2.5 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                    {formatPKR(row.revenue)}
                  </td>
                  <td className="px-5 py-2.5 text-right whitespace-nowrap">
                    <div className="flex items-center justify-end gap-2.5">
                      <div className="hidden sm:block h-1.5 w-14 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-teal-700/80 dark:bg-teal-400/80"
                          style={{ width: `${row.relativeWidth}%` }}
                        />
                      </div>
                      <span className="w-11 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400">
                        {(row.share * 100).toFixed(1)}%
                      </span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

interface DimensionBarChartProps {
  title: string;
  subtitle: string;
  items: NameRevenueItem[];
  isDark: boolean;
  layout?: 'vertical' | 'horizontal';
  tall?: boolean;
}

function DimensionBarChart({
  title,
  subtitle,
  items,
  isDark,
  layout = 'horizontal',
  tall = false,
}: DimensionBarChartProps) {
  const colors = getChartColors(isDark);
  const sorted = useMemo(() => [...items].sort((a, b) => b.revenue - a.revenue), [items]);
  const total = useMemo(() => sorted.reduce((s, r) => s + r.revenue, 0), [sorted]);
  const chartHeight =
    layout === 'vertical'
      ? Math.max(tall ? 340 : 280, sorted.length * 42)
      : tall
        ? 340
        : 280;

  return (
    <div className="rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
        </div>
        <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
          {formatPKRCompact(total)}
        </span>
      </div>

      {sorted.length === 0 ? (
        <div className="mt-6 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
          No data returned for this breakdown.
        </div>
      ) : (
        <div className="mt-5 w-full min-w-0" style={{ height: chartHeight }}>
          <ResponsiveContainer width="100%" height="100%">
            {layout === 'vertical' ? (
              <BarChart data={sorted} layout="vertical" margin={{ top: 4, right: 18, left: 8, bottom: 4 }}>
                <CartesianGrid stroke={colors.grid} strokeDasharray="3 3" horizontal={false} />
                <XAxis
                  type="number"
                  tickFormatter={(v) => formatPKRCompact(Number(v))}
                  tick={{ fill: colors.axisText, fontSize: 11 }}
                  axisLine={{ stroke: colors.grid }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={102}
                  tick={{ fill: colors.axisText, fontSize: 11.5 }}
                  tickFormatter={(v: string) => (v.length > 15 ? `${v.slice(0, 13)}…` : v)}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: isDark ? 'rgba(148,163,184,0.06)' : 'rgba(15,23,42,0.035)' }}
                  content={
                    <ChartTooltip
                      valueType="pkr"
                      extraRow={(row) => {
                        const rev = typeof row.revenue === 'number' ? row.revenue : 0;
                        return total > 0
                          ? { label: 'Share', value: `${((rev / total) * 100).toFixed(1)}%` }
                          : null;
                      }}
                    />
                  }
                />
                <Bar dataKey="revenue" name="Revenue" fill={colors.accent} radius={[0, 3, 3, 0]} maxBarSize={26} />
              </BarChart>
            ) : (
              <BarChart data={sorted} margin={{ top: 8, right: 12, left: 4, bottom: 8 }}>
                <CartesianGrid stroke={colors.grid} strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: colors.axisText, fontSize: 12 }}
                  axisLine={{ stroke: colors.grid }}
                  tickLine={false}
                  interval={0}
                  tickFormatter={(v: string) => (v.length > 14 ? `${v.slice(0, 12)}…` : v)}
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
                      extraRow={(row) => {
                        const rev = typeof row.revenue === 'number' ? row.revenue : 0;
                        return total > 0
                          ? { label: 'Share', value: `${((rev / total) * 100).toFixed(1)}%` }
                          : null;
                      }}
                    />
                  }
                />
                <Bar dataKey="revenue" name="Revenue" fill={colors.accent} radius={[3, 3, 0, 0]} maxBarSize={52} />
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

export function AnalysisPage({ data, loading, error, isDark, onRetry }: AnalysisPageProps) {
  const [filter, setFilter] = useState<DimensionFilter>('all');

  const colors = getChartColors(isDark);

  const leaders = useMemo(() => {
    if (!data) return [];
    const pick = (label: string, items: NameRevenueItem[]) => {
      if (items.length === 0) return null;
      const sorted = [...items].sort((a, b) => b.revenue - a.revenue);
      const total = sorted.reduce((s, r) => s + r.revenue, 0);
      return {
        label,
        name: sorted[0].name,
        share: total > 0 ? (sorted[0].revenue / total) * 100 : 0,
      };
    };
    return [
      pick('Top Region', data.region),
      pick('Top Category', data.category),
      pick('Top Product', data.product),
      pick('Top Channel', data.channel),
    ].filter((x): x is { label: string; name: string; share: number } => Boolean(x));
  }, [data]);

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <ChartCardSkeleton heightClass="h-72" />
          <ChartCardSkeleton heightClass="h-72" />
        </div>
        <TableSkeleton rows={5} />
      </div>
    );
  }

  if (error && !data) {
    return <ErrorState title="Could not load analysis" message={error} onRetry={onRetry} />;
  }

  if (!data) {
    return (
      <EmptyState
        title="No breakdown data"
        message="Regional, category, product, and channel figures will display here once loaded."
        onRetry={onRetry}
      />
    );
  }

  const channelTotal = data.channel.reduce((sum, item) => sum + item.revenue, 0);
  const sortedChannels = [...data.channel].sort((a, b) => b.revenue - a.revenue);

  const showRegion = filter === 'all' || filter === 'region';
  const showCategory = filter === 'all' || filter === 'category';
  const showProduct = filter === 'all' || filter === 'product';
  const showChannel = filter === 'all' || filter === 'channel';

  const channelCard = (
    <div className="rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Revenue by Channel
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Revenue distribution across sales channels.
          </p>
        </div>
        <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
          {sortedChannels.length} channels
        </span>
      </div>

      {sortedChannels.length === 0 ? (
        <div className="mt-6 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
          No channel data returned.
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-1 items-center gap-6 sm:grid-cols-2">
          <div className="relative h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={sortedChannels}
                  dataKey="revenue"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={64}
                  outerRadius={92}
                  paddingAngle={2}
                  stroke="none"
                >
                  {sortedChannels.map((entry, idx) => (
                    <Cell
                      key={entry.name}
                      fill={colors.piePalette[idx % colors.piePalette.length]}
                    />
                  ))}
                </Pie>
                <Tooltip
                  content={
                    <ChartTooltip
                      valueType="pkr"
                      extraRow={(row) => {
                        const rev = typeof row.revenue === 'number' ? row.revenue : 0;
                        return channelTotal > 0
                          ? { label: 'Share', value: `${((rev / channelTotal) * 100).toFixed(1)}%` }
                          : null;
                      }}
                    />
                  }
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Total</span>
              <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                {formatPKRCompact(channelTotal)}
              </span>
            </div>
          </div>

          <div className="space-y-3">
            {sortedChannels.map((entry, idx) => {
              const pct = channelTotal > 0 ? (entry.revenue / channelTotal) * 100 : 0;
              return (
                <div key={entry.name} className="space-y-1">
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-xs"
                        style={{ backgroundColor: colors.piePalette[idx % colors.piePalette.length] }}
                        aria-hidden="true"
                      />
                      <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                        {entry.name}
                      </span>
                    </span>
                    <span className="font-mono text-xs font-medium tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {pct.toFixed(1)}%
                    </span>
                  </div>
                  <div className="pl-5 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {formatPKR(entry.revenue)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-6 animate-view-enter">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Revenue Analysis
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Breakdown by region, category, product, and channel. Click any table column header to sort.
          </p>
        </div>

        <div
          role="group"
          aria-label="Filter analysis dimension"
          className="inline-flex flex-wrap items-center rounded-md border border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80 p-0.5 w-fit"
        >
          {FILTER_OPTIONS.map((opt) => {
            const active = filter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilter(opt.id)}
                aria-pressed={active}
                className={`rounded-sm px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 dark:focus-visible:ring-teal-400 ${
                  active
                    ? 'bg-white dark:bg-slate-950 text-teal-800 dark:text-teal-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Leaders Summary Strip */}
      {leaders.length > 0 && filter === 'all' && (
        <section
          aria-label="Top performers"
          className="grid grid-cols-1 divide-y divide-slate-200/80 dark:divide-slate-800 rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 sm:grid-cols-2 lg:grid-cols-4 sm:divide-y-0 lg:divide-x"
        >
          {leaders.map((leader, idx) => (
            <div
              key={leader.label}
              className={`px-5 py-3.5 ${idx >= 2 ? 'sm:border-t lg:border-t-0 border-slate-200/80 dark:border-slate-800' : ''} ${idx % 2 === 1 ? 'sm:border-l lg:border-l-0 border-slate-200/80 dark:border-slate-800' : ''}`}
            >
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {leader.label}
              </div>
              <div className="mt-1 flex items-baseline justify-between gap-2">
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {leader.name}
                </span>
                <span className="font-mono text-xs tabular-nums text-teal-700 dark:text-teal-400 shrink-0">
                  {leader.share.toFixed(1)}%
                </span>
              </div>
            </div>
          ))}
        </section>
      )}

      {filter === 'all' ? (
        <>
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <DimensionBarChart
              title="Revenue by Region"
              subtitle="Geographic revenue distribution."
              items={data.region}
              isDark={isDark}
            />
            {channelCard}
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <DimensionBarChart
              title="Revenue by Category"
              subtitle="Category performance ranked by revenue."
              items={data.category}
              isDark={isDark}
            />
            <DimensionBarChart
              title="Revenue by Product"
              subtitle="Product-level revenue contribution."
              items={data.product}
              isDark={isDark}
              layout="vertical"
            />
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <SortableBreakdownTable title="Region Breakdown" labelColumn="Region" items={data.region} />
            <SortableBreakdownTable title="Channel Breakdown" labelColumn="Channel" items={data.channel} />
            <SortableBreakdownTable title="Category Breakdown" labelColumn="Category" items={data.category} />
            <SortableBreakdownTable title="Product Breakdown" labelColumn="Product" items={data.product} />
          </div>
        </>
      ) : (
        <div className="space-y-6">
          {showRegion && (
            <>
              <DimensionBarChart
                title="Revenue by Region"
                subtitle="Geographic revenue distribution."
                items={data.region}
                isDark={isDark}
                tall
              />
              <SortableBreakdownTable title="Region Breakdown" labelColumn="Region" items={data.region} />
            </>
          )}
          {showCategory && (
            <>
              <DimensionBarChart
                title="Revenue by Category"
                subtitle="Category performance ranked by revenue."
                items={data.category}
                isDark={isDark}
                tall
              />
              <SortableBreakdownTable title="Category Breakdown" labelColumn="Category" items={data.category} />
            </>
          )}
          {showProduct && (
            <>
              <DimensionBarChart
                title="Revenue by Product"
                subtitle="Product-level revenue contribution."
                items={data.product}
                isDark={isDark}
                layout="vertical"
                tall
              />
              <SortableBreakdownTable title="Product Breakdown" labelColumn="Product" items={data.product} />
            </>
          )}
          {showChannel && (
            <>
              {channelCard}
              <SortableBreakdownTable title="Channel Breakdown" labelColumn="Channel" items={data.channel} />
            </>
          )}
        </div>
      )}
    </div>
  );
}
