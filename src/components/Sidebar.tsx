import {
  BarChart3,
  LayoutDashboard,
  MessageSquareText,
  Moon,
  Scale,
  Sun,
  TrendingUp,
  X,
} from 'lucide-react';
import type { ComponentType } from 'react';
import type { PageId } from '../types/dashboard';

interface SidebarProps {
  activePage: PageId;
  onSelectPage: (page: PageId) => void;
  isDark: boolean;
  onToggleTheme: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const PRIMARY_NAV: Array<{ id: PageId; label: string; icon: ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'analysis', label: 'Analysis', icon: BarChart3 },
  { id: 'forecast', label: 'Forecast', icon: TrendingUp },
  { id: 'model', label: 'Model', icon: Scale },
];

const ASSISTANT_NAV: Array<{ id: PageId; label: string; icon: ComponentType<{ className?: string }> }> = [
  { id: 'analyst', label: 'AI Analyst', icon: MessageSquareText },
];

export function Sidebar({
  activePage,
  onSelectPage,
  isDark,
  onToggleTheme,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const handleSelect = (id: PageId) => {
    onSelectPage(id);
    onCloseMobile();
  };

  const renderGroup = (
    heading: string,
    items: Array<{ id: PageId; label: string; icon: ComponentType<{ className?: string }> }>,
  ) => (
    <div>
      <div className="mb-1.5 px-3 text-[11px] font-medium text-slate-400 dark:text-slate-500">
        {heading}
      </div>
      <ul className="space-y-0.5">
        {items.map(({ id, label, icon: Icon }) => {
          const isActive = activePage === id;
          return (
            <li key={id}>
              <button
                type="button"
                onClick={() => handleSelect(id)}
                aria-current={isActive ? 'page' : undefined}
                className={`group flex w-full items-center gap-3 rounded-md px-3 py-2 text-[13.5px] transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 dark:focus-visible:ring-teal-400 ${
                  isActive
                    ? 'bg-teal-50/90 font-semibold text-teal-800 dark:bg-teal-500/12 dark:text-teal-300'
                    : 'font-medium text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 transition-colors duration-150 ${
                    isActive
                      ? 'text-teal-700 dark:text-teal-400'
                      : 'text-slate-400 group-hover:text-slate-600 dark:text-slate-500 dark:group-hover:text-slate-300'
                  }`}
                />
                <span>{label}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );

  const navContent = (
    <div className="flex h-full flex-col bg-white dark:bg-slate-900 border-r border-slate-200/90 dark:border-slate-800">
      <div className="flex h-16 items-center justify-between px-5 border-b border-slate-200/80 dark:border-slate-800 shrink-0">
        <button
          type="button"
          onClick={() => handleSelect('overview')}
          className="flex items-center gap-2.5 min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 dark:focus-visible:ring-teal-400 rounded-md"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-teal-700 text-white dark:bg-teal-500 dark:text-slate-950">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
              <path d="M4 18V12M10 18V8M16 18V11M20 6l-5 4-4-2-7 5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <span className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap truncate">
            Sales Intelligence
          </span>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="inline-flex h-10 w-10 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav aria-label="Primary navigation" className="flex-1 overflow-y-auto px-3 py-5 space-y-6">
        {renderGroup('Analytics', PRIMARY_NAV)}
        {renderGroup('Workspace', ASSISTANT_NAV)}
      </nav>

      <div className="border-t border-slate-200/80 dark:border-slate-800 p-3 shrink-0">
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          className="flex w-full items-center justify-between rounded-md px-3 py-2 text-[13px] font-medium text-slate-600 transition-colors duration-150 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 dark:focus-visible:ring-teal-400"
        >
          <span className="flex items-center gap-3 whitespace-nowrap">
            {isDark ? <Sun className="h-4 w-4 text-slate-400" /> : <Moon className="h-4 w-4 text-slate-500" />}
            <span>Appearance</span>
          </span>
          <span className="text-xs font-mono text-slate-400 dark:text-slate-500">
            {isDark ? 'Dark' : 'Light'}
          </span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-60">
        {navContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px] transition-opacity"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="fixed inset-y-0 left-0 w-72 max-w-[85vw] shadow-xl">
            {navContent}
          </div>
        </div>
      )}
    </>
  );
}
