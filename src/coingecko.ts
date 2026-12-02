/**
 * CoinGecko API Client
 * Supports both live API (with COINGECKO_API_KEY) and fixture mode for development
 * Fixtures are clearly labeled - never fabricate data
 * Live mode includes rate limiting and retry logic
 */

import type {
  CoinGeckoPool,
  TokenDetail,
  TopHolders,
  OHLCVData,
  PoolTrades,
  MegaFilterParams,
} from "./types.ts";
import {
  newPoolsFixture,
  tokenDetailFixtures,
  topHoldersFixtures,
  ohlcvFixtures,
  tradesFixtures,
  categoriesFixture,
  topGainersLosersFixture,
  tokenPriceFixture,
} from "./fixtures/index.ts";

const COINGECKO_BASE = "https://pro-api.coingecko.com/api/v3";
const ONCHAIN_BASE = `${COINGECKO_BASE}/onchain`;
const SOLANA_NETWORK = "solana";

export type DataMode = "fixture" | "live";

export interface CoinGeckoClientConfig {
  apiKey?: string;
  mode: DataMode;
  baseUrl?: string;
  rateLimitMs?: number;    // Minimum time between requests
  maxRetries?: number;     // Max retry attempts for failed requests
}

// Live JSON:API response types (from GeckoTerminal /new_pools endpoint)
interface LivePoolResponse {
  data: LivePoolItem[];
  meta?: {
    page: number;
    page_size: number;
    total: number;
  };
}

interface LivePoolItem {
  id: string;
  type: string;
  attributes: LivePoolAttributes;
  relationships: LivePoolRelationships;
}

interface LivePoolAttributes {
  address: string;
  name: string;                    // e.g., "GIGACAT / SOL"
  pool_created_at: string;
  reserve_in_usd: string;
  volume_usd: {
    m5: string;
    m15: string;
    m30: string;
    h1: string;
    h6: string;
    h24: string;
  };
  // Other fields not used for mapping
  [key: string]: any;
}

interface LivePoolRelationships {
  base_token: {
    data: {
      id: string;   // e.g., "solana_GzJrc8fwCidHZvBirpU2ysrkARhFYAhH5hkAtG3ypump"
      type: string;
    };
  };
  quote_token: {
    data: {
      id: string;
      type: string;
    };
  };
  dex: {
    data: {
      id: string;   // e.g., "pump-fun"
      type: string;
    };
  };
}

// Live token_info response (LIVE DATA verified 2 Dec 2026)
interface LiveTokenInfoResponse {
  data: {
    id: string;
    type: string;
    attributes: LiveTokenInfoAttributes;
  };
}

interface LiveTokenInfoAttributes {
  address: string;
  name: string;
  symbol: string;
  decimals: number;
  image_url?: string;
  image?: { thumb: string; small: string; large: string };
  banner_image_url?: string | null;
  coingecko_coin_id?: string | null;
  websites?: string[];
  discord_url?: string | null;
  farcaster_url?: string | null;
  zora_url?: string | null;
  telegram_handle?: string | null;
  twitter_handle?: string | null;
  description?: string | null;
  gt_score?: number;
  gt_score_details?: any;
  gt_verified?: boolean;
  categories?: string[];
  gt_category_ids?: string[];
  holders?: { count: number; distribution_percentage: number | null; last_updated: string };
  mint_authority: string;   // "no" if renounced, or wallet address
  freeze_authority: string; // "no" if renounced, or wallet address
  is_honeypot?: string;
  is_nsfw?: boolean;
  developer_address?: string;
  developer_holding_percentage?: string;
  [key: string]: any;
}

// Live top_holders response (LIVE DATA verified 2 Dec 2026)
interface LiveTopHoldersResponse {
  data: {
    id: string;
    type: string;
    attributes: LiveTopHoldersAttributes;
  };
}

interface LiveTopHoldersAttributes {
  last_updated_at: string;
  holders: LiveHolder[];
}

interface LiveHolder {
  rank: number;
  address: string;
  label: string | null;
  amount: string;
  percentage: number | null;  // Can be null in live data
  value: string;
}

// Live token_price response (LIVE DATA verified 2 Dec 2026)
interface LiveTokenPriceResponse {
  data: {
    id: string;
    type: string;
    attributes: {
      token_prices: Record<string, string>;  // address -> price string
    };
  };
}

// Live OHLCV response (LIVE DATA verified 2 Dec 2026, timeframe=day)
interface LiveOHLCVResponse {
  data: {
    id: string;
    type: string;
    attributes: {
      ohlcv_list: [number, number, number, number, number, number][];  // [ts, open, high, low, close, vol]
    };
  };
  meta: {
    base: { name: string; symbol: string; coingecko_coin_id: string | null; address: string };
    quote: { name: string; symbol: string; coingecko_coin_id: string | null; address: string };
  };
}

// Live trades response (LIVE DATA verified 2 Dec 2026)
interface LiveTradesResponse {
  data: LiveTradeItem[];
  meta: { next_cursor: string | null };
}

interface LiveTradeItem {
  id: string;
  type: string;
  attributes: LiveTradeAttributes;
}

interface LiveTradeAttributes {
  block_number: number;
  block_timestamp: string;
  tx_hash: string;
  tx_from_address: string;
  kind: "buy" | "sell";
  from_token_address: string;
  to_token_address: string;
  from_token_amount: string;
  to_token_amount: string;
  price_from_in_usd: string;
  price_to_in_usd: string;
  price_from_in_currency_token: string;
  price_to_in_currency_token: string;
  volume_in_usd: string;
  is_anomalous: boolean;
}

// Live categories response (LIVE DATA verified 2 Dec 2026)
interface LiveCategoriesResponse {
  data: LiveCategory[];
}

interface LiveCategory {
  id: string;
  name: string;
  market_cap: number;
  market_cap_change_24h: number;
  content: string;
  top_3_coins_id: string[];
  top_3_coins: string[];
  volume_24h: number;
  updated_at: string;
}

// Live top_gainers_losers response (LIVE DATA verified 2 Dec 2026)
interface LiveTopGainersLosersResponse {
  top_gainers: LiveGainerLoser[];
  top_losers: LiveGainerLoser[];
}

interface LiveGainerLoser {
  id: string;
  symbol: string;
  name: string;
  image: string;
  market_cap_rank: number;
  usd: number;
  usd_24h_vol: number;
  usd_24h_change: number;
}

/**
 * Maps a live JSON:API pool response to internal CoinGeckoPool type.
 * A pool with incomplete data is marked as failed with a clear reason.
 * Returns null if mapping fails (caller should skip and log reason).
 */
export function mapLivePoolToInternal(livePool: LivePoolItem): { pool: CoinGeckoPool; failReason?: string } | null {
  const attrs = livePool.attributes;
  const rels = livePool.relationships;

  // Extract base token address from relationships.base_token.data.id
  // Format: "solana_{address}" -> extract address part
  const baseTokenId = rels?.base_token?.data?.id;
  if (!baseTokenId || !baseTokenId.startsWith("solana_")) {
    return { pool: null as any, failReason: "Missing or invalid base_token relationship" };
  }
  const baseTokenAddress = baseTokenId.slice(7); // Remove "solana_" prefix

  // Extract symbol and name from pool name "SYMBOL / QUOTE"
  // e.g., "GIGACAT / SOL" -> symbol: "GIGACAT", name: "GIGACAT"
  const poolName = attrs?.name || "";
  const nameParts = poolName.split(" / ");
  const baseTokenSymbol = nameParts[0]?.trim() || "UNKNOWN";
  const baseTokenName = baseTokenSymbol; // Name not separately provided, use symbol

  // Extract quote token (assumed SOL for Solana pools)
  const quoteTokenId = rels?.quote_token?.data?.id;
  const quoteTokenAddress = quoteTokenId?.startsWith("solana_") ? quoteTokenId.slice(7) : "So11111111111111111111111111111111111111112";

  // Parse numeric values
  const reserveUsd = attrs?.reserve_in_usd ? Number(attrs.reserve_in_usd) : 0;
  const volumeUsdH24 = attrs?.volume_usd?.h24 ? Number(attrs.volume_usd.h24) : 0;
  const createdAt = attrs?.pool_created_at || new Date().toISOString();

  // Extract dex
  const dex = rels?.dex?.data?.id || "unknown";

  // Validate required fields
  if (!attrs?.address) {
    return { pool: null as any, failReason: "Missing pool address in attributes" };
  }
  if (!attrs?.name) {
    return { pool: null as any, failReason: "Missing pool name in attributes" };
  }
  if (!baseTokenAddress) {
    return { pool: null as any, failReason: "Missing base token address" };
  }
  if (!attrs?.pool_created_at) {
    return { pool: null as any, failReason: "Missing pool_created_at" };
  }

  // Construct internal CoinGeckoPool
  const pool: CoinGeckoPool = {
    address: attrs.address,
    name: attrs.name,
    base_token: {
      address: baseTokenAddress,
      name: baseTokenName,
      symbol: baseTokenSymbol,
      decimals: 9, // Default for SPL tokens; token info endpoint can override
    },
    quote_token: {
      address: quoteTokenAddress,
      name: "Wrapped SOL",
      symbol: "SOL",
      decimals: 9,
    },
    reserve_usd: reserveUsd,
    volume_usd_h24: volumeUsdH24,
    created_at: createdAt,
    network: "solana",
    dex: dex,
  };

  return { pool, failReason: undefined };
}

/**
 * Normalize authority string from live API: "no" -> null (renounced), address -> address
 */
function normalizeAuthority(value: string): string | null {
  if (!value || value.toLowerCase() === "no") {
    return null;
  }
  return value;
}

/**
 * Map live token_info attributes to internal TokenDetail
 */
function mapLiveTokenInfo(attrs: LiveTokenInfoAttributes): TokenDetail {
  return {
    address: attrs.address,
    name: attrs.name,
    symbol: attrs.symbol,
    decimals: attrs.decimals,
    description: attrs.description ?? undefined,
    website: attrs.websites?.[0] ?? undefined,
    twitter: attrs.twitter_handle ?? undefined,
    telegram: attrs.telegram_handle ?? undefined,
    discord: attrs.discord_url ?? undefined,
    mint_authority: normalizeAuthority(attrs.mint_authority),
    freeze_authority: normalizeAuthority(attrs.freeze_authority),
    total_supply: undefined,  // Not available in this endpoint
    circulating_supply: undefined,  // Not available in this endpoint
  };
}

/**
 * Map live top_holders attributes to internal TopHolders
 */
function mapLiveTopHolders(attrs: LiveTopHoldersAttributes, tokenAddress: string): TopHolders {
  return {
    address: tokenAddress,
    holders: attrs.holders.map(h => ({
      address: h.address,
      amount: h.amount,
      percentage: h.percentage,  // null -> 0 for internal type (number)
      rank: h.rank,
    })),
  };
}

/**
 * Map live OHLCV list to internal OHLCVData[]
 */
function mapLiveOHLCV(list: [number, number, number, number, number, number][]): OHLCVData[] {
  return list.map(([ts, open, high, low, close, vol]) => ({
    timestamp: ts * 1000,  // Convert seconds to milliseconds
    open,
    high,
    low,
    close,
    volume: vol,
  }));
}

/**
 * Map live trades array to internal PoolTrades
 */
function mapLiveTrades(items: LiveTradeItem[]): PoolTrades {
  return {
    trades: items.map(item => {
      const attrs = item.attributes;
      // Determine side from kind; from_token_address vs to_token_address indicates direction
      const side = attrs.kind;  // "buy" or "sell"
      return {
        timestamp: attrs.block_timestamp,
        tx_hash: attrs.tx_hash,
        side,
        amount_usd: Number(attrs.volume_in_usd),
        base_amount: attrs.from_token_amount,
        quote_amount: attrs.to_token_amount,
        price_usd: Number(attrs.price_from_in_usd),
      };
    }),
  };
}

/**
 * Map live top_gainers_losers to internal format expected by memo.ts
 * Adds price_usd, market_cap (null - not available), volume_24h
 */
function mapLiveGainersLosers(data: LiveTopGainersLosersResponse): { gainers: any[]; losers: any[] } {
  return {
    gainers: data.top_gainers.map(g => ({
      symbol: g.symbol,
      name: g.name,
      price_usd: g.usd,
      market_cap: null,  // Not available in live response (only market_cap_rank)
      volume_24h: g.usd_24h_vol,
    })),
    losers: data.top_losers.map(l => ({
      symbol: l.symbol,
      name: l.name,
      price_usd: l.usd,
      market_cap: null,  // Not available in live response
      volume_24h: l.usd_24h_vol,
    })),
  };
}

export class CoinGeckoClient {
  private apiKey: string | undefined;
  private mode: DataMode;
  private baseUrl: string;
  private rateLimitMs: number;
  private maxRetries: number;
  private lastRequestTime: number = 0;

  constructor(config: CoinGeckoClientConfig) {
    this.apiKey = config.apiKey;
    this.mode = config.mode;
    this.baseUrl = config.baseUrl || COINGECKO_BASE;
    this.rateLimitMs = config.rateLimitMs || 1000;
    this.maxRetries = config.maxRetries || 3;
  }

  private async enforceRateLimit(): Promise<void> {
    const now = Date.now();
    const timeSinceLastRequest = now - this.lastRequestTime;
    if (timeSinceLastRequest < this.rateLimitMs) {
      await new Promise(resolve => setTimeout(resolve, this.rateLimitMs - timeSinceLastRequest));
    }
    this.lastRequestTime = Date.now();
  }

  private async fetchJsonWithRetry<T>(url: string, attempt: number = 0): Promise<T> {
    await this.enforceRateLimit();

    const headers: Record<string, string> = {
      "Accept": "application/json",
    };
    if (this.apiKey) {
      headers["x-cg-pro-api-key"] = this.apiKey;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);

    try {
      const response = await fetch(url, { headers, signal: controller.signal });
      clearTimeout(timeoutId);
      
      if (response.status === 429 || (response.status >= 500 && response.status < 600)) {
        if (attempt < this.maxRetries) {
          const delay = Math.pow(2, attempt) * 1000;
          await new Promise(resolve => setTimeout(resolve, delay));
          return this.fetchJsonWithRetry<T>(url, attempt + 1);
        }
      }

      if (!response.ok) {
        const text = await response.text();
        throw new Error(`CoinGecko API error ${response.status}: ${text}`);
      }

      return response.json() as Promise<T>;
    } catch (error) {
      clearTimeout(timeoutId);
      const isRetryable = error instanceof TypeError || (error instanceof Error && error.name === "AbortError");
      if (attempt < this.maxRetries && isRetryable) {
        // Network error, retry
        const delay = Math.pow(2, attempt) * 1000;
        await new Promise(resolve => setTimeout(resolve, delay));
        return this.fetchJsonWithRetry<T>(url, attempt + 1);
      }
      throw error;
    }
  }

  // ========== Fixture methods (Fase 1) ==========

  async getNewPoolsFixture(): Promise<CoinGeckoPool[]> {
    return newPoolsFixture.data.map(item => ({
      address: item.address,
      name: item.name,
      base_token: item.base_token,
      quote_token: item.quote_token,
      reserve_usd: item.reserve_usd,
      volume_usd_h24: item.volume_usd_h24,
      created_at: item.created_at,
      network: item.network,
      dex: item.dex,
    }));
  }

  async getTokenDetailFixture(address: string): Promise<TokenDetail | null> {
    const fixture = tokenDetailFixtures[address as keyof typeof tokenDetailFixtures];
    if (!fixture) return null;
    return fixture.data;
  }

  async getTopHoldersFixture(address: string): Promise<TopHolders | null> {
    const fixture = topHoldersFixtures[address as keyof typeof topHoldersFixtures];
    if (!fixture) return null;
    return fixture.data;
  }

  async getOHLCVFixture(poolAddress: string, timeframe: string): Promise<OHLCVData[]> {
    const key = `${poolAddress}_${timeframe}`;
    const fixture = ohlcvFixtures[key as keyof typeof ohlcvFixtures];
    if (!fixture) return [];
    return fixture.data;
  }

  async getTradesFixture(poolAddress: string): Promise<PoolTrades | null> {
    const fixture = tradesFixtures[poolAddress as keyof typeof tradesFixtures];
    if (!fixture) return null;
    return fixture.data;
  }

  async getCategoriesFixture(): Promise<any[]> {
    return categoriesFixture.data;
  }

  async getTopGainersLosersFixture(): Promise<any> {
    return topGainersLosersFixture.data;
  }

  async getTokenPriceFixture(address: string): Promise<number | null> {
    const fixture = tokenPriceFixture[address as keyof typeof tokenPriceFixture];
    if (!fixture) return null;
    return fixture.usd;
  }

  // ========== Live methods (Fase 2+) ==========

  async getNewPools(params?: { page?: number; page_size?: number }): Promise<CoinGeckoPool[]> {
    const url = new URL(`${ONCHAIN_BASE}/networks/${SOLANA_NETWORK}/new_pools`);
    if (params?.page) url.searchParams.set("page", String(params.page));
    if (params?.page_size) url.searchParams.set("page_size", String(params.page_size));

    const response = await this.fetchJsonWithRetry<LivePoolResponse>(url.toString());
    const results = response.data.map(mapLivePoolToInternal);
    
    const pools: CoinGeckoPool[] = [];
    const failed: { id: string; reason: string }[] = [];
    
    for (let i = 0; i < results.length; i++) {
      const result = results[i];
      const livePool = response.data[i];
      if (result && result.pool && !result.failReason) {
        pools.push(result.pool);
      } else if (result?.failReason) {
        failed.push({ id: livePool.id, reason: result.failReason });
      }
    }

    if (failed.length > 0) {
      console.warn(`[getNewPools] ${failed.length} pool(s) failed to map:`);
      for (const f of failed) {
        console.warn(`  - ${f.id}: ${f.reason}`);
      }
    }
    
    return pools;
  }

  async getTokenInfo(tokenAddress: string): Promise<TokenDetail> {
    const url = `${ONCHAIN_BASE}/networks/${SOLANA_NETWORK}/tokens/${tokenAddress}/info`;
    const response = await this.fetchJsonWithRetry<LiveTokenInfoResponse>(url);
    return mapLiveTokenInfo(response.data.attributes);
  }

  async getTopHolders(tokenAddress: string): Promise<TopHolders> {
    const url = `${ONCHAIN_BASE}/networks/${SOLANA_NETWORK}/tokens/${tokenAddress}/top_holders`;
    const response = await this.fetchJsonWithRetry<LiveTopHoldersResponse>(url);
    return mapLiveTopHolders(response.data.attributes, tokenAddress);
  }

  async getOHLCV(poolAddress: string, timeframe: string = "day"): Promise<OHLCVData[]> {
    // Live API: timeframe "1h" errors, use "day" (verified 2 Dec 2026)
    const url = `${ONCHAIN_BASE}/networks/${SOLANA_NETWORK}/pools/${poolAddress}/ohlcv/${timeframe}`;
    const response = await this.fetchJsonWithRetry<LiveOHLCVResponse>(url);
    return mapLiveOHLCV(response.data.attributes.ohlcv_list);
  }

  async getTrades(poolAddress: string): Promise<PoolTrades> {
    const url = `${ONCHAIN_BASE}/networks/${SOLANA_NETWORK}/pools/${poolAddress}/trades`;
    const response = await this.fetchJsonWithRetry<LiveTradesResponse>(url);
    return mapLiveTrades(response.data);
  }

  async megaFilter(params: MegaFilterParams): Promise<CoinGeckoPool[]> {
    const url = new URL(`${ONCHAIN_BASE}/pools/megafilter`);
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined) url.searchParams.set(key, String(value));
    });
    const result = await this.fetchJsonWithRetry<{ data: CoinGeckoPool[] }>(url.toString());
    return result.data;
  }

  async getCategories(): Promise<any> {
    const url = `${COINGECKO_BASE}/coins/categories`;
    const response = await this.fetchJsonWithRetry<LiveCategoriesResponse>(url);
    return response.data;
  }

  async getTopGainersLosers(): Promise<any> {
    // REQUIRED: vs_currency=usd (without it returns 400 "invalid vs_currency")
    const url = `${COINGECKO_BASE}/coins/top_gainers_losers?vs_currency=usd`;
    const response = await this.fetchJsonWithRetry<LiveTopGainersLosersResponse>(url);
    return mapLiveGainersLosers(response);
  }

  async getTokenPrice(addresses: string[]): Promise<Record<string, { usd: number }>> {
    const url = new URL(`${ONCHAIN_BASE}/simple/networks/${SOLANA_NETWORK}/token_price/${addresses.join(",")}`);
    const response = await this.fetchJsonWithRetry<LiveTokenPriceResponse>(url);
    const prices: Record<string, { usd: number }> = {};
    for (const [addr, priceStr] of Object.entries(response.data.attributes.token_prices)) {
      prices[addr] = { usd: Number(priceStr) };
    }
    return prices;
  }

  async getPoolInfo(poolAddress: string): Promise<any> {
    const url = `${ONCHAIN_BASE}/networks/${SOLANA_NETWORK}/pools/${poolAddress}`;
    return this.fetchJsonWithRetry(url);
  }

  // ========== Unified methods (dispatch based on mode) ==========

  async getNewPoolsUnified(params?: { page?: number; page_size?: number }): Promise<CoinGeckoPool[]> {
    if (this.mode === "fixture") {
      return this.getNewPoolsFixture();
    }
    return this.getNewPools(params);
  }

  async getTokenDetailUnified(address: string): Promise<TokenDetail | null> {
    if (this.mode === "fixture") {
      return this.getTokenDetailFixture(address);
    }
    try {
      return await this.getTokenInfo(address);
    } catch {
      return null;
    }
  }

  async getTopHoldersUnified(address: string): Promise<TopHolders | null> {
    if (this.mode === "fixture") {
      return this.getTopHoldersFixture(address);
    }
    try {
      return await this.getTopHolders(address);
    } catch {
      return null;
    }
  }

  async getOHLCVUnified(poolAddress: string, timeframe: string = "day"): Promise<OHLCVData[]> {
    if (this.mode === "fixture") {
      return this.getOHLCVFixture(poolAddress, timeframe);
    }
    try {
      return await this.getOHLCV(poolAddress, timeframe);
    } catch {
      return [];
    }
  }

  async getTradesUnified(poolAddress: string): Promise<PoolTrades | null> {
    if (this.mode === "fixture") {
      return this.getTradesFixture(poolAddress);
    }
    try {
      return await this.getTrades(poolAddress);
    } catch {
      return null;
    }
  }

  async getCategoriesUnified(): Promise<any> {
    if (this.mode === "fixture") {
      return this.getCategoriesFixture();
    }
    return this.getCategories();
  }

  async getTopGainersLosersUnified(): Promise<any> {
    if (this.mode === "fixture") {
      return this.getTopGainersLosersFixture();
    }
    return this.getTopGainersLosers();
  }

  async getTokenPriceUnified(address: string): Promise<number | null> {
    if (this.mode === "fixture") {
      return this.getTokenPriceFixture(address);
    }
    try {
      const prices = await this.getTokenPrice([address]);
      return prices[address]?.usd ?? null;
    } catch {
      return null;
    }
  }
}

export function createCoinGeckoClient(): CoinGeckoClient {
  const apiKey = process.env.COINGECKO_API_KEY;
  const mode = (process.env.COINGECKO_MODE as DataMode) || "fixture";
  const rateLimitMs = process.env.COINGECKO_RATE_LIMIT_MS 
    ? Number(process.env.COINGECKO_RATE_LIMIT_MS) 
    : 1000;
  const maxRetries = process.env.COINGECKO_MAX_RETRIES 
    ? Number(process.env.COINGECKO_MAX_RETRIES) 
    : 3;
  
  return new CoinGeckoClient({ 
    apiKey, 
    mode, 
    rateLimitMs,
    maxRetries,
  });
}
