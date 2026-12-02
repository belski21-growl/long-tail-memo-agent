/**
 * CoinGecko API Client
 * Supports both live API (with COINGECKO_API_KEY) and fixture mode for development
 * Fixtures are clearly labeled - never fabricate data
 */

import { newPoolsFixture } from "./fixtures/new_pools.js";
import { tokenDetailFixtures } from "./fixtures/token_detail.js";
import { topHoldersFixtures } from "./fixtures/top_holders.js";
import { ohlcvFixtures } from "./fixtures/ohlcv.js";
import { tradesFixtures } from "./fixtures/trades.js";
import { categoriesFixture } from "./fixtures/categories.js";
import { topGainersLosersFixture, tokenPriceFixture } from "./fixtures/categories.js";

const COINGECKO_BASE = "https://pro-api.coingecko.com/api/v3";
const ONCHAIN_BASE = `${COINGECKO_BASE}/onchain`;
const SOLANA_NETWORK = "solana";

/** @typedef {"fixture"|"live"} DataMode */

/**
 * @typedef {Object} CoinGeckoClientConfig
 * @property {string} [apiKey]
 * @property {DataMode} mode
 * @property {string} [baseUrl]
 */

export class CoinGeckoClient {
  /**
   * @param {CoinGeckoClientConfig} config
   */
  constructor(config) {
    this.apiKey = config.apiKey;
    this.mode = config.mode;
    this.baseUrl = config.baseUrl || COINGECKO_BASE;
  }

  /** @type {string|undefined} */
  apiKey;

  /** @type {DataMode} */
  mode;

  /** @type {string} */
  baseUrl;

  /**
   * @returns {Record<string, string>}
   */
  headers() {
    const h = {
      "Content-Type": "application/json",
      "Accept": "application/json",
    };
    if (this.apiKey) {
      h["x-cg-pro-api-key"] = this.apiKey;
    }
    return h;
  }

  /**
   * @template T
   * @param {string} url
   * @returns {Promise<T>}
   */
  async fetchJson(url) {
    if (this.mode === "fixture") {
      throw new Error("Fixture mode: use fixture methods directly");
    }
    const response = await fetch(url, { headers: this.headers() });
    if (!response.ok) {
      const text = await response.text();
      throw new Error(`CoinGecko API error ${response.status}: ${text}`);
    }
    return response.json();
  }

  // ========== Fixture methods (for Fase 1 development) ==========

  /**
   * @returns {Promise<CoinGeckoPool[]>}
   */
  async getNewPoolsFixture() {
    console.log("[FIXTURE] Loading new_pools data");
    return newPoolsFixture.data;
  }

  /**
   * @param {string} address
   * @returns {Promise<TokenDetail|null>}
   */
  async getTokenDetailFixture(address) {
    console.log(`[FIXTURE] Loading token detail for ${address}`);
    const fixture = tokenDetailFixtures[address];
    return fixture?.data ?? null;
  }

  /**
   * @param {string} address
   * @returns {Promise<TopHolders|null>}
   */
  async getTopHoldersFixture(address) {
    console.log(`[FIXTURE] Loading top holders for ${address}`);
    const fixture = topHoldersFixtures[address];
    return fixture?.data ?? null;
  }

  /**
   * @param {string} poolAddress
   * @param {string} [timeframe="1h"]
   * @returns {Promise<OHLCVData[]>}
   */
  async getOHLCVFixture(poolAddress, timeframe = "1h") {
    console.log(`[FIXTURE] Loading OHLCV for ${poolAddress} ${timeframe}`);
    const key = `${poolAddress}_${timeframe}`;
    return ohlcvFixtures[key]?.data ?? [];
  }

  /**
   * @param {string} poolAddress
   * @returns {Promise<PoolTrades|null>}
   */
  async getTradesFixture(poolAddress) {
    console.log(`[FIXTURE] Loading trades for ${poolAddress}`);
    const fixture = tradesFixtures[poolAddress];
    return fixture?.data ?? null;
  }

  /**
   * @returns {Promise<any>}
   */
  async getCategoriesFixture() {
    console.log("[FIXTURE] Loading categories");
    return categoriesFixture.data;
  }

  /**
   * @returns {Promise<any>}
   */
  async getTopGainersLosersFixture() {
    console.log("[FIXTURE] Loading top gainers/losers");
    return topGainersLosersFixture.data;
  }

  /**
   * @param {string} address
   * @returns {Promise<number|null>}
   */
  async getTokenPriceFixture(address) {
    console.log(`[FIXTURE] Loading token price for ${address}`);
    return tokenPriceFixture[address]?.usd ?? null;
  }

  // ========== Live API methods (for Fase 2+) ==========

  /**
   * @param {Object} [params]
   * @param {number} [params.page]
   * @param {number} [params.page_size]
   * @returns {Promise<CoinGeckoPool[]>}
   */
  async getNewPools(params = {}) {
    const url = new URL(`${ONCHAIN_BASE}/networks/${SOLANA_NETWORK}/new_pools`);
    if (params.page) url.searchParams.set("page", String(params.page));
    if (params.page_size) url.searchParams.set("page_size", String(params.page_size));
    const result = await this.fetchJson(url.toString());
    return result.data;
  }

  /**
   * @param {string[]} addresses
   * @returns {Promise<Record<string, {usd: number}>>}
   */
  async getTokenPrice(addresses) {
    const url = new URL(`${ONCHAIN_BASE}/simple/networks/${SOLANA_NETWORK}/token_price/${addresses.join(",")}`);
    return this.fetchJson(url.toString());
  }

  /**
   * @param {string} poolAddress
   * @returns {Promise<any>}
   */
  async getPoolInfo(poolAddress) {
    const url = `${ONCHAIN_BASE}/networks/${SOLANA_NETWORK}/pools/${poolAddress}`;
    return this.fetchJson(url);
  }

  /**
   * @param {string} tokenAddress
   * @returns {Promise<TokenDetail>}
   */
  async getTokenInfo(tokenAddress) {
    const url = `${ONCHAIN_BASE}/networks/${SOLANA_NETWORK}/tokens/${tokenAddress}/info`;
    const result = await this.fetchJson(url);
    return result.data;
  }

  /**
   * @param {string} tokenAddress
   * @returns {Promise<TopHolders>}
   */
  async getTopHolders(tokenAddress) {
    const url = `${ONCHAIN_BASE}/networks/${SOLANA_NETWORK}/tokens/${tokenAddress}/top_holders`;
    const result = await this.fetchJson(url);
    return result.data;
  }

  /**
   * @param {string} poolAddress
   * @param {string} timeframe
   * @returns {Promise<OHLCVData[]>}
   */
  async getOHLCV(poolAddress, timeframe) {
    const url = `${ONCHAIN_BASE}/networks/${SOLANA_NETWORK}/pools/${poolAddress}/ohlcv/${timeframe}`;
    const result = await this.fetchJson(url);
    return result.data;
  }

  /**
   * @param {string} poolAddress
   * @returns {Promise<PoolTrades>}
   */
  async getTrades(poolAddress) {
    const url = `${ONCHAIN_BASE}/networks/${SOLANA_NETWORK}/pools/${poolAddress}/trades`;
    const result = await this.fetchJson(url);
    return result.data;
  }

  /**
   * @param {MegaFilterParams} params
   * @returns {Promise<CoinGeckoPool[]>}
   */
  async megaFilter(params) {
    const url = new URL(`${ONCHAIN_BASE}/pools/megafilter`);
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined) url.searchParams.set(key, String(value));
    });
    const result = await this.fetchJson(url.toString());
    return result.data;
  }

  /**
   * @returns {Promise<any>}
   */
  async getCategories() {
    const url = `${COINGECKO_BASE}/coins/categories`;
    return this.fetchJson(url);
  }

  /**
   * @returns {Promise<any>}
   */
  async getTopGainersLosers() {
    const url = `${COINGECKO_BASE}/coins/top_gainers_losers`;
    return this.fetchJson(url);
  }

  // ========== Unified methods (dispatch based on mode) ==========

  /**
   * @param {Object} [params]
   * @returns {Promise<CoinGeckoPool[]>}
   */
  async getNewPoolsUnified(params) {
    if (this.mode === "fixture") {
      return this.getNewPoolsFixture();
    }
    return this.getNewPools(params);
  }

  /**
   * @param {string} address
   * @returns {Promise<TokenDetail|null>}
   */
  async getTokenDetailUnified(address) {
    if (this.mode === "fixture") {
      return this.getTokenDetailFixture(address);
    }
    try {
      return await this.getTokenInfo(address);
    } catch {
      return null;
    }
  }

  /**
   * @param {string} address
   * @returns {Promise<TopHolders|null>}
   */
  async getTopHoldersUnified(address) {
    if (this.mode === "fixture") {
      return this.getTopHoldersFixture(address);
    }
    try {
      return await this.getTopHolders(address);
    } catch {
      return null;
    }
  }

  /**
   * @param {string} poolAddress
   * @param {string} [timeframe="1h"]
   * @returns {Promise<OHLCVData[]>}
   */
  async getOHLCVUnified(poolAddress, timeframe = "1h") {
    if (this.mode === "fixture") {
      return this.getOHLCVFixture(poolAddress, timeframe);
    }
    try {
      return await this.getOHLCV(poolAddress, timeframe);
    } catch {
      return [];
    }
  }

  /**
   * @param {string} poolAddress
   * @returns {Promise<PoolTrades|null>}
   */
  async getTradesUnified(poolAddress) {
    if (this.mode === "fixture") {
      return this.getTradesFixture(poolAddress);
    }
    try {
      return await this.getTrades(poolAddress);
    } catch {
      return null;
    }
  }

  /**
   * @returns {Promise<any>}
   */
  async getCategoriesUnified() {
    if (this.mode === "fixture") {
      return this.getCategoriesFixture();
    }
    return this.getCategories();
  }

  /**
   * @returns {Promise<any>}
   */
  async getTopGainersLosersUnified() {
    if (this.mode === "fixture") {
      return this.getTopGainersLosersFixture();
    }
    return this.getTopGainersLosers();
  }

  /**
   * @param {string} address
   * @returns {Promise<number|null>}
   */
  async getTokenPriceUnified(address) {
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

/**
 * @returns {CoinGeckoClient}
 */
export function createCoinGeckoClient() {
  const apiKey = process.env.COINGECKO_API_KEY;
  /** @type {DataMode} */
  const mode = (process.env.COINGECKO_MODE) || "fixture";
  return new CoinGeckoClient({ apiKey, mode });
}
