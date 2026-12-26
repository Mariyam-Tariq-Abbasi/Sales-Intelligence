import type { ForecastPoint } from '../types/dashboard';

export function formatPKR(value: number | null | undefined, options?: { decimals?: number }): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const decimals = options?.decimals ?? 0;
  return `PKR ${new Intl.NumberFormat('en-PK', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value)}`;
}

export function formatPKRCompact(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}PKR ${(abs / 1_000_000_000).toFixed(1)}B`;
  if (abs >= 1_000_000) return `${sign}PKR ${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}PKR ${(abs / 1_000).toFixed(0)}K`;
  return `${sign}PKR ${abs.toFixed(0)}`;
}

export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('en-PK', {
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatPercent(fraction: number | null | undefined, decimals = 1): string {
  if (fraction === null || fraction === undefined || !Number.isFinite(fraction)) return '—';
  return `${(fraction * 100).toFixed(decimals)}%`;
}

export function formatShortDate(dateStr: string): string {
  if (!dateStr) return '—';
  const date = new Date(dateStr.length === 10 ? `${dateStr}T00:00:00Z` : dateStr);
  if (Number.isNaN(date.getTime())) return dateStr;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export function formatFullDate(dateStr: string | undefined): string {
  if (!dateStr) return '—';
  const date = new Date(dateStr.length === 10 ? `${dateStr}T00:00:00Z` : dateStr);
  if (Number.isNaN(date.getTime())) return dateStr;
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export function formatMonthLabel(monthStr: string): string {
  if (!monthStr) return '—';
  const iso = /^\d{4}-\d{2}$/.test(monthStr) ? `${monthStr}-01T00:00:00Z` : monthStr;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return monthStr;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    year: '2-digit',
    timeZone: 'UTC',
  }).format(date);
}

function escapeCsvCell(value: string | number): string {
  let str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadForecastCsv(rows: ForecastPoint[], days: number): void {
  const header = ['date', 'forecast_revenue_pkr', 'low_pkr', 'high_pkr'];
  const lines = [
    header.join(','),
    ...rows.map((r) =>
      [r.date, r.revenue.toFixed(2), r.low.toFixed(2), r.high.toFixed(2)]
        .map(escapeCsvCell)
        .join(','),
    ),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `sales-forecast-${days}d.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
