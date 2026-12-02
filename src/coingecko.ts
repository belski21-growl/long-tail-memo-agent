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
    this.rateLimitMs = config.rateLimitMs || 1000; // Default 1 req/sec
    this.maxRetries = config.maxRetries || 3;
  }

  private headers(): Record<string, string> {
    const h: Record<string, string> = {
      "Content-Type": "application/json",
      "Accept": "application/json",
    };
    if (this.apiKey) {
      h["x-cg-pro-api-key"] = this.apiKey;
    }
    return h;
  }

  private async enforceRateLimit(): Promise<void> {
    const now = Date.now();
    const timeSinceLastRequest = now - this.lastRequestTime;
    if (timeSinceLastRequest < this.rateLimitMs) {
      const waitTime = this.rateLimitMs - timeSinceLastRequest;
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }
    this.lastRequestTime = Date.now();
  }

  private async fetchJsonWithRetry<T>(url: string, attempt: number = 1): Promise<T> {
    if (this.mode === "fixture") {
      throw new Error("Fixture mode: use fixture methods directly");
    }
    
    await this.enforceRateLimit();
    
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);
    
    try {
      const response = await fetch(url, { 
        headers: this.headers(),
        signal: controller.signal,
      });
      
      clearTimeout(timeoutId);
      
      if (!response.ok) {
        const text = await response.text();
        const error = new Error(`CoinGecko API error ${response.status}: ${text}`);
        
        // Retry on rate limit (429) or server errors (5xx)
        const isRetryable = response.status === 429 || response.status >= 500;
        
        if (isRetryable && attempt < this.maxRetries) {
          const delay = Math.min(1000 * Math.pow(2, attempt), 10000); // Exponential backoff, max 10s
          console.warn(`[CoinGecko] Request failed (${response.status}), retrying in ${delay}ms (attempt ${attempt}/${this.maxRetries})`);
          await new Promise(resolve => setTimeout(resolve, delay));
          return this.fetchJsonWithRetry<T>(url, attempt + 1);
        }
        
        throw error;
      }
      
      return response.json() as Promise<T>;
    } catch (error) {
      clearTimeout(timeoutId);
      
      // Retry on network errors
      if (attempt < this.maxRetries && error instanceof Error) {
        const isRetryable = error.name === "AbortError" || 
                            error.message.includes("network") ||
                            error.message.includes("timeout") ||
                            error.message.includes("ECONNREFUSED");
        
        if (isRetryable) {
          const delay = Math.min(1000 * Math.pow(2, attempt), 10000);
          console.warn(`[CoinGecko] Network error, retrying in ${delay}ms (attempt ${attempt}/${this.maxRetries}): ${error.message}`);
          await new Promise(resolve => setTimeout(resolve, delay));
          return this.fetchJsonWithRetry<T>(url, attempt + 1);
        }
      }
      
      throw error;
    }
  }

  // ========== Fixture methods (for Fase 1 development) ==========

  async getNewPoolsFixture(): Promise<CoinGeckoPool[]> {
    console.log("[FIXTURE] Loading new_pools data");
    return newPoolsFixture.data;
  }

  async getTokenDetailFixture(address: string): Promise<TokenDetail | null> {
    console.log(`[FIXTURE] Loading token detail for ${address}`);
    const fixture = tokenDetailFixtures[address];
    return fixture?.data ?? null;
  }

  async getTopHoldersFixture(address: string): Promise<TopHolders | null> {
    console.log(`[FIXTURE] Loading top holders for ${address}`);
    const fixture = topHoldersFixtures[address];
    return fixture?.data ?? null;
  }

  async getOHLCVFixture(poolAddress: string, timeframe: string = "1h"): Promise<OHLCVData[]> {
    console.log(`[FIXTURE] Loading OHLCV for ${poolAddress} (${timeframe})`);
    const fixture = ohlcvFixtures[`${poolAddress}_${timeframe}`];
    return fixture?.data ?? [];
  }

  async getTradesFixture(poolAddress: string): Promise<PoolTrades | null> {
    console.log(`[FIXTURE] Loading trades for ${poolAddress}`);
    const fixture = tradesFixtures[poolAddress];
    return fixture?.data ?? null;
  }

  async getCategoriesFixture(): Promise<any> {
    console.log("[FIXTURE] Loading categories");
    return categoriesFixture.data;
  }

  async getTopGainersLosersFixture(): Promise<any> {
    console.log("[FIXTURE] Loading top gainers/losers");
    return topGainersLosersFixture.data;
  }

  async getTokenPriceFixture(address: string): Promise<number | null> {
    console.log(`[FIXTURE] Loading token price for ${address}`);
    return tokenPriceFixture[address]?.usd ?? null;
  }

  // ========== Live methods (call real API) ==========

  async getNewPools(params?: { page?: number; page_size?: number }): Promise<CoinGeckoPool[]> {
    const url = new URL(`${ONCHAIN_BASE}/networks/${SOLANA_NETWORK}/new_pools`);
    if (params?.page) url.searchParams.set("page", String(params.page));
    if (params?.page_size) url.searchParams.set("page_size", String(params.page_size));
    
    const result = await this.fetchJsonWithRetry<LivePoolResponse>(url.toString());
    
    const pools: CoinGeckoPool[] = [];
    const failed: { id: string; reason: string }[] = [];
    
    for (const livePool of result.data) {
      const mapped = mapLivePoolToInternal(livePool);
      if (mapped && mapped.pool) {
        pools.push(mapped.pool);
      } else if (mapped?.failReason) {
        failed.push({ id: livePool.id, reason: mapped.failReason });
      }
    }
    
    if (failed.length > 0) {
      console.warn(`[CoinGecko] ${failed.length} pool(s) failed to map:`);
      for (const f of failed) {
        console.warn(`  - ${f.id}: ${f.reason}`);
      }
    }
    
    return pools;
  }

  async getTokenPrice(addresses: string[]): Promise<Record<string, { usd: number }>> {
    const url = new URL(`${ONCHAIN_BASE}/simple/networks/${SOLANA_NETWORK}/token_price/${addresses.join(",")}`);
    return this.fetchJsonWithRetry<Record<string, { usd: number }>>(url.toString());
  }

  async getPoolInfo(poolAddress: string): Promise<any> {
    const url = `${ONCHAIN_BASE}/networks/${SOLANA_NETWORK}/pools/${poolAddress}`;
    return this.fetchJsonWithRetry(url);
  }

  async getTokenInfo(tokenAddress: string): Promise<TokenDetail> {
    const url = `${ONCHAIN_BASE}/networks/${SOLANA_NETWORK}/tokens/${tokenAddress}/info`;
    const result = await this.fetchJsonWithRetry<{ data: TokenDetail }>(url);
    return result.data;
  }

  async getTopHolders(tokenAddress: string): Promise<TopHolders> {
    const url = `${ONCHAIN_BASE}/networks/${SOLANA_NETWORK}/tokens/${tokenAddress}/top_holders`;
    const result = await this.fetchJsonWithRetry<{ data: TopHolders }>(url);
    return result.data;
  }

  async getOHLCV(poolAddress: string, timeframe: string): Promise<OHLCVData[]> {
    const url = `${ONCHAIN_BASE}/networks/${SOLANA_NETWORK}/pools/${poolAddress}/ohlcv/${timeframe}`;
    const result = await this.fetchJsonWithRetry<{ data: OHLCVData[] }>(url);
    return result.data;
  }

  async getTrades(poolAddress: string): Promise<PoolTrades> {
    const url = `${ONCHAIN_BASE}/networks/${SOLANA_NETWORK}/pools/${poolAddress}/trades`;
    const result = await this.fetchJsonWithRetry<{ data: PoolTrades }>(url);
    return result.data;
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
    return this.fetchJsonWithRetry(url);
  }

  async getTopGainersLosers(): Promise<any> {
    const url = `${COINGECKO_BASE}/coins/top_gainers_losers`;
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

  async getOHLCVUnified(poolAddress: string, timeframe: string = "1h"): Promise<OHLCVData[]> {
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
