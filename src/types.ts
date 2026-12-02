/**
 * Core types for Memo Desk agent
 * Fixtures are clearly labeled as such - never fabricate data
 */

export type CoinGeckoPool = {
  address: string;
  name: string;
  base_token: TokenInfo;
  quote_token: TokenInfo;
  reserve_usd: number;
  volume_usd_h24: number;
  created_at: string;
  network: string;
  dex: string;
};

export type TokenInfo = {
  address: string;
  name: string;
  symbol: string;
  decimals: number;
  price_usd?: number;
};

export type TokenDetail = {
  address: string;
  name: string;
  symbol: string;
  decimals: number;
  description?: string;
  website?: string;
  twitter?: string;
  telegram?: string;
  discord?: string;
  mint_authority?: string | null;
  freeze_authority?: string | null;
  total_supply?: string;
  circulating_supply?: string;
};

export type TopHolders = {
  address: string;
  holders: HolderInfo[];
};

export type HolderInfo = {
  address: string;
  amount: string;
  percentage: number | null;  // Can be null in live data
  rank: number;
};

export type OHLCVData = {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};

export type PoolTrades = {
  trades: Trade[];
};

export type Trade = {
  timestamp: string;
  tx_hash: string;
  side: 'buy' | 'sell';
  amount_usd: number;
  base_amount: string;
  quote_amount: string;
  price_usd: number;
};

export type MegaFilterParams = {
  network: string;
  min_liquidity_usd?: number;
  max_liquidity_usd?: number;
  min_volume_usd_h24?: number;
  max_volume_usd_h24?: number;
  min_pool_age_days?: number;
  max_pool_age_days?: number;
  dex_ids?: string[];
  token_addresses?: string[];
  page?: number;
  page_size?: number;
};

export type ScreeningResult = {
  pool: CoinGeckoPool;
  passed: boolean;
  reasons: string[];
  liquidity_usd: number;
  pool_age_hours: number;
  mint_authority_renounced: boolean;
  freeze_authority_renounced: boolean;
  holder_concentration_pct: number | null;
  top_10_holder_pct: number | null;
};

export type MemoDraft = {
  id: string;
  pool_address: string;
  token_address: string;
  token_symbol: string;
  token_name: string;
  timestamp: string;
  price_usd: number | null;
  price_change_24h: number | null;
  liquidity_usd: number;
  volume_24h_usd: number;
  pool_age_hours: number;
  mint_authority: string | null;
  freeze_authority: string | null;
  top_10_holder_pct: number | null;
  holder_count: number;
  category_peers: CategoryPeer[];
  security_flags: string[];
  data_sources: DataSource[];
  llm_summary: string;
  signature?: string;
};

export type CategoryPeer = {
  symbol: string;
  name: string;
  price_usd: number | null;
  market_cap_usd: number | null;
  volume_24h_usd: number | null;
  liquidity_usd: number | null;
  source: string;
};

export type DataSource = {
  field: string;
  value: string | number | null;
  source: string;
  endpoint: string;
  timestamp: string;
};

export type AgentWallet = {
  publicKey: string;
  secretKeyBase64: string;
};
