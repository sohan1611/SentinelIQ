import type { Company } from "./company"

export interface WatchlistItem {
  id: string;
  company: Company;
  added_at: string;
  latest_score: number | null;
  // Optional: an older backend does not send these.
  latest_verdict?: string | null;
  latest_limited?: boolean;
  latest_run_at?: string | null;
}
