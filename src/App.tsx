import { Menu, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Sidebar } from './components/Sidebar';
import { AnalysisPage } from './pages/AnalysisPage';
import { AnalystPage } from './pages/AnalystPage';
import { ForecastPage } from './pages/ForecastPage';
import { ModelPage } from './pages/ModelPage';
import { OverviewPage } from './pages/OverviewPage';
import type { DashboardData, ForecastDays, PageId } from './types/dashboard';

const PAGE_TITLES: Record<PageId, string> = {
  overview: 'Overview',
  analysis: 'Analysis',
  forecast: 'Forecast',
  model: 'Model',
  analyst: 'AI Analyst',
};

const THEME_STORAGE_KEY = 'sales-intelligence-theme';

function getInitialDarkMode(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
  } catch {
    // Ignore storage errors
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
}

export default function App() {
  const [activePage, setActivePage] = useState<PageId>('overview');
  const [days, setDays] = useState<ForecastDays>(30);
  const [isDark, setIsDark] = useState<boolean>(getInitialDarkMode);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }, [isDark]);

  const loadDashboard = useCallback(async (horizon: ForecastDays, signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/dashboard?days=${horizon}`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal,
      });

      const payload = (await response.json().catch(() => null)) as
        | (DashboardData & { error?: never })
        | { error?: string }
        | null;

      if (!response.ok || !payload || ('error' in payload && payload.error)) {
        const message =
          (payload && 'error' in payload && payload.error) ||
          'Unable to load sales dashboard data. Please retry.';
        setError(message);
        return;
      }

      setData(payload as DashboardData);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setError('Network error while fetching dashboard data. Please check your connection and retry.');
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadDashboard(days, controller.signal);
    return () => controller.abort();
  }, [days, loadDashboard]);

  const handleRetry = () => {
    void loadDashboard(days);
  };

  return (
    <div className="min-h-screen bg-slate-50/90 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <Sidebar
        activePage={activePage}
        onSelectPage={setActivePage}
        isDark={isDark}
        onToggleTheme={() => setIsDark((prev) => !prev)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-h-screen flex-col lg:pl-60">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-slate-200/90 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0 whitespace-nowrap">
              <span className="hidden sm:inline text-slate-400 dark:text-slate-500">Sales Intelligence</span>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-700" aria-hidden="true">/</span>
              <h1 className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                {PAGE_TITLES[activePage]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {data?.data_end && (
              <span className="hidden md:inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                <span>Through</span>
                <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                  {data.data_end}
                </span>
              </span>
            )}
            <button
              type="button"
              onClick={handleRetry}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 dark:focus-visible:ring-teal-400"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Refresh</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-7">
          {error && data && (
            <div
              role="alert"
              className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-md border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 px-4 py-2.5 text-xs text-rose-800 dark:text-rose-200"
            >
              <span>{error}</span>
              <button
                type="button"
                onClick={handleRetry}
                className="font-medium underline underline-offset-2 hover:text-rose-950 dark:hover:text-rose-100 whitespace-nowrap"
              >
                Retry
              </button>
            </div>
          )}

          <div key={activePage}>
            {activePage === 'overview' && (
              <OverviewPage
                data={data}
                loading={loading}
                error={error}
                isDark={isDark}
                onRetry={handleRetry}
              />
            )}
            {activePage === 'analysis' && (
              <AnalysisPage
                data={data}
                loading={loading}
                error={error}
                isDark={isDark}
                onRetry={handleRetry}
              />
            )}
            {activePage === 'forecast' && (
              <ForecastPage
                data={data}
                days={days}
                onChangeDays={setDays}
                loading={loading}
                error={error}
                isDark={isDark}
                onRetry={handleRetry}
              />
            )}
            {activePage === 'model' && (
              <ModelPage
                data={data}
                loading={loading}
                error={error}
                isDark={isDark}
                onRetry={handleRetry}
              />
            )}
            {activePage === 'analyst' && (
              <AnalystPage days={days} dataEnd={data?.data_end} />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
