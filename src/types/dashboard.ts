export type ForecastDays = 7 | 14 | 30;

export type PageId = 'overview' | 'analysis' | 'forecast' | 'model' | 'analyst';

export interface NameRevenueItem {
  name: string;
  revenue: number;
}

export interface MonthlyPoint {
  month: string;
  revenue: number;
  profit: number;
}

export interface DailyPoint {
  date: string;
  revenue: number;
}

export interface ForecastPoint {
  date: string;
  revenue: number;
  low: number;
  high: number;
}

export interface ModelScore {
  mae: number;
  wape: number;
}

export interface HorizonMetrics {
  ridge: ModelScore;
  baseline: ModelScore;
}

export interface DashboardData {
  kpis: {
    revenue: number;
    profit: number;
    orders: number;
    avg_order_value: number;
  };
  monthly: MonthlyPoint[];
  region: NameRevenueItem[];
  category: NameRevenueItem[];
  product: NameRevenueItem[];
  channel: NameRevenueItem[];
  recent_daily: DailyPoint[];
  forecast: ForecastPoint[];
  total_revenue?: number;
  data_end?: string;
  data_age_days?: number;
  metrics: Record<string, HorizonMetrics>;
}

export interface ToolUsedRecord {
  name: string;
  status: 'ok' | 'error';
  argsSummary?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  toolsUsed?: ToolUsedRecord[];
  timestamp: string;
  isError?: boolean;
}
