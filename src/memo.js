/**
 * Memo Generator
 * Creates due-diligence memo drafts with cited data sources
 * Uses stub LLM for Fase 1 (replaceable with real LLM in Fase 2)
 * All claims without data are marked "tidak diketahui"
 */

import { CoinGeckoClient } from "./coingecko.js";
import { randomUUID } from "crypto";

/**
 * @typedef {Object} MemoContext
 * @property {CoinGeckoPool} pool
 * @property {ScreeningResult} screening
 * @property {TokenDetail|null} tokenDetail
 * @property {TopHolders|null} topHolders
 * @property {OHLCVData[]} ohlcv
 * @property {PoolTrades|null} trades
 * @property {number|null} tokenPrice
 * @property {CategoryPeer[]} categoryPeers
 * @property {number|null} priceChange24h
 */

async function buildContext(client, screeningResult) {
  const pool = screeningResult.pool;
  const tokenAddress = pool.base_token.address;

  // Fetch all required data in parallel
  const [tokenDetail, topHolders, ohlcv, trades, tokenPrice, categories, gainersLosers] =
    await Promise.all([
      client.getTokenDetailUnified(tokenAddress),
      client.getTopHoldersUnified(tokenAddress),
      client.getOHLCVUnified(pool.address, "1h"),
      client.getTradesUnified(pool.address),
      client.getTokenPriceUnified(tokenAddress),
      client.getCategoriesUnified(),
      client.getTopGainersLosersUnified(),
    ]);

  // Calculate 24h price change from OHLCV
  let priceChange24h = null;
  if (ohlcv.length >= 2) {
    const oldest = ohlcv[0];
    const newest = ohlcv[ohlcv.length - 1];
    if (oldest.close > 0) {
      priceChange24h = ((newest.close - oldest.close) / oldest.close) * 100;
    }
  }

  // Build category peers from gainers/losers (simplified)
  /** @type {CategoryPeer[]} */
  const categoryPeers = [];
  if (gainersLosers?.gainers) {
    for (const g of gainersLosers.gainers.slice(0, 3)) {
      categoryPeers.push({
        symbol: g.symbol,
        name: g.name,
        price_usd: g.price_usd ?? null,
        market_cap_usd: g.market_cap ?? null,
        volume_24h_usd: g.volume_24h ?? null,
        liquidity_usd: null,
        source: "CoinGecko /coins/top_gainers_losers (fixture)",
      });
    }
  }
  if (gainersLosers?.losers) {
    for (const l of gainersLosers.losers.slice(0, 2)) {
      categoryPeers.push({
        symbol: l.symbol,
        name: l.name,
        price_usd: l.price_usd ?? null,
        market_cap_usd: l.market_cap ?? null,
        volume_24h_usd: l.volume_24h ?? null,
        liquidity_usd: null,
        source: "CoinGecko /coins/top_gainers_losers (fixture)",
      });
    }
  }

  return {
    pool,
    screening: screeningResult,
    tokenDetail,
    topHolders,
    ohlcv,
    trades,
    tokenPrice,
    categoryPeers,
    priceChange24h,
  };
}

function buildDataSources(ctx) {
  /** @type {DataSource[]} */
  const sources = [];
  const now = new Date().toISOString();
  const pool = ctx.pool;

  sources.push({
    field: "pool_address",
    value: pool.address,
    source: "CoinGecko /onchain/networks/solana/new_pools (fixture)",
    endpoint: "/onchain/networks/solana/new_pools",
    timestamp: now,
  });

  sources.push({
    field: "token_address",
    value: pool.base_token.address,
    source: "CoinGecko /onchain/networks/solana/new_pools (fixture)",
    endpoint: "/onchain/networks/solana/new_pools",
    timestamp: now,
  });

  sources.push({
    field: "liquidity_usd",
    value: pool.reserve_usd ?? "tidak diketahui",
    source: "CoinGecko /onchain/networks/solana/new_pools (fixture)",
    endpoint: "/onchain/networks/solana/new_pools",
    timestamp: now,
  });

  sources.push({
    field: "volume_24h_usd",
    value: pool.volume_usd_h24 ?? "tidak diketahui",
    source: "CoinGecko /onchain/networks/solana/new_pools (fixture)",
    endpoint: "/onchain/networks/solana/new_pools",
    timestamp: now,
  });

  sources.push({
    field: "pool_age_hours",
    value: ctx.screening.pool_age_hours.toFixed(1),
    source: "Calculated from pool.created_at",
    endpoint: "/onchain/networks/solana/new_pools",
    timestamp: now,
  });

  if (ctx.tokenDetail) {
    sources.push({
      field: "mint_authority",
      value: ctx.tokenDetail.mint_authority ?? "renounced",
      source: "CoinGecko /onchain/networks/solana/tokens/{address}/info (fixture)",
      endpoint: `/onchain/networks/solana/tokens/${pool.base_token.address}/info`,
      timestamp: now,
    });

    sources.push({
      field: "freeze_authority",
      value: ctx.tokenDetail.freeze_authority ?? "renounced",
      source: "CoinGecko /onchain/networks/solana/tokens/{address}/info (fixture)",
      endpoint: `/onchain/networks/solana/tokens/${pool.base_token.address}/info`,
      timestamp: now,
    });

    sources.push({
      field: "total_supply",
      value: ctx.tokenDetail.total_supply ?? "tidak diketahui",
      source: "CoinGecko /onchain/networks/solana/tokens/{address}/info (fixture)",
      endpoint: `/onchain/networks/solana/tokens/${pool.base_token.address}/info`,
      timestamp: now,
    });
  } else {
    sources.push({
      field: "mint_authority",
      value: "tidak diketahui",
      source: "Token detail fetch failed",
      endpoint: `/onchain/networks/solana/tokens/${pool.base_token.address}/info`,
      timestamp: now,
    });
    sources.push({
      field: "freeze_authority",
      value: "tidak diketahui",
      source: "Token detail fetch failed",
      endpoint: `/onchain/networks/solana/tokens/${pool.base_token.address}/info`,
      timestamp: now,
    });
  }

  if (ctx.topHolders) {
    sources.push({
      field: "top_10_holder_pct",
      value: ctx.screening.top_10_holder_pct.toFixed(1) + "%",
      source: "CoinGecko /onchain/networks/solana/tokens/{address}/top_holders (fixture)",
      endpoint: `/onchain/networks/solana/tokens/${pool.base_token.address}/top_holders`,
      timestamp: now,
    });

    sources.push({
      field: "holder_count",
      value: ctx.topHolders.holders.length,
      source: "CoinGecko /onchain/networks/solana/tokens/{address}/top_holders (fixture)",
      endpoint: `/onchain/networks/solana/tokens/${pool.base_token.address}/top_holders`,
      timestamp: now,
    });
  } else {
    sources.push({
      field: "top_10_holder_pct",
      value: "tidak diketahui",
      source: "Holder data fetch failed",
      endpoint: `/onchain/networks/solana/tokens/${pool.base_token.address}/top_holders`,
      timestamp: now,
    });
  }

  if (ctx.tokenPrice !== null) {
    sources.push({
      field: "price_usd",
      value: ctx.tokenPrice,
      source: "CoinGecko /onchain/simple/networks/solana/token_price (fixture)",
      endpoint: `/onchain/simple/networks/solana/token_price/${pool.base_token.address}`,
      timestamp: now,
    });
  } else {
    sources.push({
      field: "price_usd",
      value: "tidak diketahui",
      source: "Token price fetch failed",
      endpoint: `/onchain/simple/networks/solana/token_price/${pool.base_token.address}`,
      timestamp: now,
    });
  }

  if (ctx.priceChange24h !== null) {
    sources.push({
      field: "price_change_24h",
      value: ctx.priceChange24h.toFixed(1) + "%",
      source: "Calculated from OHLCV (fixture)",
      endpoint: `/onchain/networks/solana/pools/${pool.address}/ohlcv/1h`,
      timestamp: now,
    });
  } else {
    sources.push({
      field: "price_change_24h",
      value: "tidak diketahui",
      source: "OHLCV data insufficient",
      endpoint: `/onchain/networks/solana/pools/${pool.address}/ohlcv/1h`,
      timestamp: now,
    });
  }

  return sources;
}

function buildSecurityFlags(ctx) {
  /** @type {string[]} */
  const flags = [];
  
  if (ctx.tokenDetail) {
    if (ctx.tokenDetail.mint_authority) {
      flags.push("Mint authority ACTIVE (not renounced)");
    } else {
      flags.push("Mint authority renounced");
    }
    if (ctx.tokenDetail.freeze_authority) {
      flags.push("Freeze authority ACTIVE (not renounced)");
    } else {
      flags.push("Freeze authority renounced");
    }
  } else {
    flags.push("Authority status: tidak diketahui");
  }

  if (ctx.screening.top_10_holder_pct > 50) {
    flags.push(`High holder concentration: top 10 hold ${ctx.screening.top_10_holder_pct.toFixed(1)}%`);
  }

  if (ctx.screening.liquidity_usd < 50000) {
    flags.push(`Low liquidity: $${ctx.screening.liquidity_usd.toLocaleString()}`);
  }

  if (ctx.screening.pool_age_hours < 24) {
    flags.push(`Very new pool: ${ctx.screening.pool_age_hours.toFixed(1)} hours old`);
  }

  return flags;
}

/**
 * Stub LLM - replaces with real LLM in Fase 2
 * Generates a structured summary from the context
 * @param {MemoContext} ctx
 * @returns {Promise<string>}
 */
async function callStubLLM(ctx) {
  const pool = ctx.pool;
  const token = pool.base_token;
  const screening = ctx.screening;
  
  let summary = `MEMO DRAFT (stub LLM) - ${token.symbol} (${token.name})\n\n`;
  summary += `OVERVIEW\n`;
  summary += `Pool ${pool.address.slice(0, 8)}... on ${pool.dex} with $${screening.liquidity_usd.toLocaleString()} liquidity. `;
  summary += `Pool age: ${screening.pool_age_hours.toFixed(1)} hours.\n\n`;

  summary += `PRICE & MARKET\n`;
  if (ctx.tokenPrice !== null) {
    summary += `Current price: $${ctx.tokenPrice.toFixed(6)}. `;
  } else {
    summary += `Current price: tidak diketahui. `;
  }
  if (ctx.priceChange24h !== null) {
    summary += `24h change: ${ctx.priceChange24h >= 0 ? "+" : ""}${ctx.priceChange24h.toFixed(1)}%. `;
  } else {
    summary += `24h change: tidak diketahui. `;
  }
  summary += `24h volume: $${pool.volume_usd_h24.toLocaleString()}.\n\n`;

  summary += `LIQUIDITY & TRADING\n`;
  summary += `Liquidity: $${screening.liquidity_usd.toLocaleString()} (${screening.liquidity_usd >= 10000 ? "passes" : "below"} minimum threshold). `;
  summary += `Recent trades: ${ctx.trades?.trades.length ?? 0} in last period.\n\n`;

  summary += `SECURITY\n`;
  if (ctx.tokenDetail) {
    summary += `Mint authority: ${ctx.tokenDetail.mint_authority ? "ACTIVE - " + ctx.tokenDetail.mint_authority.slice(0, 8) + "..." : "renounced"}. `;
    summary += `Freeze authority: ${ctx.tokenDetail.freeze_authority ? "ACTIVE - " + ctx.tokenDetail.freeze_authority.slice(0, 8) + "..." : "renounced"}. `;
  } else {
    summary += `Mint authority: tidak diketahui. Freeze authority: tidak diketahui. `;
  }
  summary += `Top 10 holders: ${screening.top_10_holder_pct.toFixed(1)}% of supply.\n\n`;

  summary += `HOLDER DISTRIBUTION\n`;
  if (ctx.topHolders) {
    summary += `${ctx.topHolders.holders.length} holders tracked. `;
    const topHolder = ctx.topHolders.holders[0];
    if (topHolder) {
      summary += `Largest holder: ${topHolder.percentage.toFixed(1)}% (${topHolder.address.slice(0, 8)}...). `;
    }
  } else {
    summary += `Holder data: tidak diketahui. `;
  }
  summary += `\n`;

  summary += `CATEGORY PEERS\n`;
  if (ctx.categoryPeers.length > 0) {
    for (const peer of ctx.categoryPeers.slice(0, 3)) {
      summary += `- ${peer.symbol} (${peer.name}): $${peer.price_usd?.toFixed(6) ?? "tidak diketahui"}, vol $${peer.volume_24h_usd?.toLocaleString() ?? "tidak diketahui"}\n`;
    }
  } else {
    summary += `Peer data: tidak diketahui\n`;
  }

  summary += `\n---\n`;
  summary += `DISCLAIMER: This memo is generated by an automated agent using CoinGecko data (fixtures in Fase 1). `;
  summary += `All figures are sourced from CoinGecko API endpoints as cited. `;
  summary += `Claims without data are marked "tidak diketahui". `;
  summary += `Not financial advice.`;

  return summary;
}

/**
 * @param {CoinGeckoClient} client
 * @param {ScreeningResult} screeningResult
 * @returns {Promise<MemoDraft>}
 */
export async function generateMemo(client, screeningResult) {
  const ctx = await buildContext(client, screeningResult);
  const pool = screeningResult.pool;
  const token = pool.base_token;

  const dataSources = buildDataSources(ctx);
  const securityFlags = buildSecurityFlags(ctx);
  const llmSummary = await callStubLLM(ctx);

  /** @type {MemoDraft} */
  const memo = {
    id: randomUUID(),
    pool_address: pool.address,
    token_address: token.address,
    token_symbol: token.symbol,
    token_name: token.name,
    timestamp: new Date().toISOString(),
    price_usd: ctx.tokenPrice,
    price_change_24h: ctx.priceChange24h,
    liquidity_usd: pool.reserve_usd ?? 0,
    volume_24h_usd: pool.volume_usd_h24 ?? 0,
    pool_age_hours: screeningResult.pool_age_hours,
    mint_authority: ctx.tokenDetail?.mint_authority ?? null,
    freeze_authority: ctx.tokenDetail?.freeze_authority ?? null,
    top_10_holder_pct: screeningResult.top_10_holder_pct,
    holder_count: ctx.topHolders?.holders.length ?? 0,
    category_peers: ctx.categoryPeers,
    security_flags: securityFlags,
    data_sources: dataSources,
    llm_summary: llmSummary,
  };

  return memo;
}

/**
 * @param {CoinGeckoClient} client
 * @param {ScreeningResult[]} screeningResults
 * @returns {Promise<MemoDraft[]>}
 */
export async function generateMemos(client, screeningResults) {
  /** @type {MemoDraft[]} */
  const memos = [];
  for (const result of screeningResults) {
    if (result.passed) {
      const memo = await generateMemo(client, result);
      memos.push(memo);
    }
  }
  return memos;
}
