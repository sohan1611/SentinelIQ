export interface Company {
  id: string;
  name: string;
  ticker: string;
  sector: string | null;
  exchange: string | null;
  last_analyzed: string | null;
  created_at: string;
}

export interface CompanySearchResult {
  id: string | null;
  name: string;
  ticker: string;
  sector: string | null;
  exchange: string | null;
  last_analyzed: string | null;
  in_database: boolean;
}
