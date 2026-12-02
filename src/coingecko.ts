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
    console.log(`[FIXTURE] Loading OHLCV for ${poolAddress} ${timeframe}`);
    const key = `${poolAddress}_${timeframe}`;
    return ohlcvFixtures[key]?.data ?? [];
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

  // ========== Live API methods (for Fase 2+) ==========

  async getNewPools(params?: { page?: number; page_size?: number }): Promise<CoinGeckoPool[]> {
    const url = new URL(`${ONCHAIN_BASE}/networks/${SOLANA_NETWORK}/new_pools`);
    if (params?.page) url.searchParams.set("page", String(params.page));
    if (params?.page_size) url.searchParams.set("page_size", String(params.page_size));
    const result = await this.fetchJsonWithRetry<{ data: CoinGeckoPool[] }>(url.toString());
    return result.data;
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
