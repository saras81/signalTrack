export type Horizon = "1yr" | "2yr" | "3yr" | "5yr";

export type PortfolioRow = {
  id: string;
  user_id: string;
  ticker: string;
  unit_cost: number;
  shares: number;
  hold_horizon: Horizon;
  created_at?: string;
};

export type SignalStrength = "Strong Buy" | "Medium Buy" | "Weak Buy";

export type EnrichedPortfolioRow = PortfolioRow & {
  currentPrice: number | null;
  totalValue: number | null;
  signal: SignalStrength;
  fairValue: number | null;
};
