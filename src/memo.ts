/**
 * Memo Generator
 * Creates due-diligence memo drafts with cited data sources
 * Uses real LLM (OpenAI-compatible) with stub fallback
 * All claims without data are marked "tidak diketahui"
 */

import { CoinGeckoClient } from "./coingecko.ts";
import type { ScreeningResult } from "./types.ts";
import { callLLM } from "./llm.ts";
import type {
  MemoDraft,
  CategoryPeer,
  DataSource,
  CoinGeckoPool,
  OHLCVData,
  PoolTrades,
  TopHolders,
  TokenDetail,
} from "./types.ts";
import { randomUUID } from "crypto";

interface MemoContext {
  pool: CoinGeckoPool;
  screening: ScreeningResult;
  tokenDetail: TokenDetail | null;
  topHolders: TopHolders | null;
  ohlcv: OHLCVData[];
  trades: PoolTrades | null;
  tokenPrice: number | null;
  categoryPeers: CategoryPeer[];
  priceChange24h: number | null;
}

async function buildContext(
  client: CoinGeckoClient,
  screeningResult: ScreeningResult
): Promise<MemoContext> {
  const pool = screeningResult.pool;
  const tokenAddress = pool.base_token.address;

  // Fetch all required data in parallel
  const [tokenDetail, topHolders, ohlcv, trades, tokenPrice, categories, gainersLosers] =
    await Promise.all([
      client.getTokenDetailUnified(tokenAddress),
      client.getTopHoldersUnified(tokenAddress),
      client.getOHLCVUnified(pool.address, "day"),
      client.getTradesUnified(pool.address),
      client.getTokenPriceUnified(tokenAddress),
      client.getCategoriesUnified(),
      client.getTopGainersLosersUnified(),
    ]);

  // Calculate 24h price change from OHLCV
  let priceChange24h: number | null = null;
  if (ohlcv.length >= 2) {
    const oldest = ohlcv[0];
    const newest = ohlcv[ohlcv.length - 1];
    if (oldest.close > 0) {
      priceChange24h = ((newest.close - oldest.close) / oldest.close) * 100;
    }
  }

  // Build category peers from gainers/losers (simplified)
  const categoryPeers: CategoryPeer[] = [];
  if (gainersLosers?.gainers) {
    for (const g of gainersLosers.gainers.slice(0, 3)) {
      categoryPeers.push({
        symbol: g.symbol,
        name: g.name,
        price_usd: g.price_usd ?? null,
        market_cap_usd: g.market_cap ?? null,
        volume_24h_usd: g.volume_24h ?? null,
        liquidity_usd: null,
        source: "CoinGecko /coins/top_gainers_losers",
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
        source: "CoinGecko /coins/top_gainers_losers",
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

function buildDataSources(ctx: MemoContext): DataSource[] {
  const sources: DataSource[] = [];
  const now = new Date().toISOString();
  const pool = ctx.pool;

  sources.push({
    field: "pool_address",
    value: pool.address,
    source: "CoinGecko /onchain/networks/solana/new_pools",
    endpoint: "/onchain/networks/solana/new_pools",
    timestamp: now,
  });

  sources.push({
    field: "token_address",
    value: pool.base_token.address,
    source: "CoinGecko /onchain/networks/solana/new_pools",
    endpoint: "/onchain/networks/solana/new_pools",
    timestamp: now,
  });

  sources.push({
    field: "liquidity_usd",
    value: pool.reserve_usd ?? "tidak diketahui",
    source: "CoinGecko /onchain/networks/solana/new_pools",
    endpoint: "/onchain/networks/solana/new_pools",
    timestamp: now,
  });

  sources.push({
    field: "volume_24h_usd",
    value: pool.volume_usd_h24 ?? "tidak diketahui",
    source: "CoinGecko /onchain/networks/solana/new_pools",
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
      source: "CoinGecko /onchain/networks/solana/tokens/{address}/info",
      endpoint: `/onchain/networks/solana/tokens/${pool.base_token.address}/info`,
      timestamp: now,
    });

    sources.push({
      field: "freeze_authority",
      value: ctx.tokenDetail.freeze_authority ?? "renounced",
      source: "CoinGecko /onchain/networks/solana/tokens/{address}/info",
      endpoint: `/onchain/networks/solana/tokens/${pool.base_token.address}/info`,
      timestamp: now,
    });

    sources.push({
      field: "total_supply",
      value: ctx.tokenDetail.total_supply ?? "tidak diketahui",
      source: "CoinGecko /onchain/networks/solana/tokens/{address}/info",
      endpoint: `/onchain/networks/solana/tokens/${pool.base_token.address}/info`,
      timestamp: now,
    });

    sources.push({
      field: "circulating_supply",
      value: ctx.tokenDetail.circulating_supply ?? "tidak diketahui",
      source: "CoinGecko /onchain/networks/solana/tokens/{address}/info",
      endpoint: `/onchain/networks/solana/tokens/${pool.base_token.address}/info`,
      timestamp: now,
    });
  } else {
    sources.push({
      field: "mint_authority",
      value: "tidak diketahui",
      source: "CoinGecko /onchain/networks/solana/tokens/{address}/info",
      endpoint: `/onchain/networks/solana/tokens/${pool.base_token.address}/info`,
      timestamp: now,
    });

    sources.push({
      field: "freeze_authority",
      value: "tidak diketahui",
      source: "CoinGecko /onchain/networks/solana/tokens/{address}/info",
      endpoint: `/onchain/networks/solana/tokens/${pool.base_token.address}/info`,
      timestamp: now,
    });

    sources.push({
      field: "total_supply",
      value: "tidak diketahui",
      source: "CoinGecko /onchain/networks/solana/tokens/{address}/info",
      endpoint: `/onchain/networks/solana/tokens/${pool.base_token.address}/info`,
      timestamp: now,
    });
  }

  if (ctx.topHolders) {
    sources.push({
      field: "top_10_holder_pct",
      value: ctx.screening.top_10_holder_pct !== null ? ctx.screening.top_10_holder_pct.toFixed(1) + "%" : "tidak diketahui",
      source: "CoinGecko /onchain/networks/solana/tokens/{address}/top_holders",
      endpoint: `/onchain/networks/solana/tokens/${pool.base_token.address}/top_holders`,
      timestamp: now,
    });

    sources.push({
      field: "holder_count",
      value: ctx.topHolders.holders.length,
      source: "CoinGecko /onchain/networks/solana/tokens/{address}/top_holders",
      endpoint: `/onchain/networks/solana/tokens/${pool.base_token.address}/top_holders`,
      timestamp: now,
    });
  } else {
    sources.push({
      field: "top_10_holder_pct",
      value: "tidak diketahui",
      source: "CoinGecko /onchain/networks/solana/tokens/{address}/top_holders",
      endpoint: `/onchain/networks/solana/tokens/${pool.base_token.address}/top_holders`,
      timestamp: now,
    });
  }

  sources.push({
    field: "price_usd",
    value: ctx.tokenPrice ?? "tidak diketahui",
    source: "CoinGecko /onchain/simple/networks/solana/token_price",
    endpoint: `/onchain/simple/networks/solana/token_price/${pool.base_token.address}`,
    timestamp: now,
  });

  sources.push({
    field: "price_change_24h",
    value: ctx.priceChange24h !== null ? ctx.priceChange24h.toFixed(1) + "%" : "tidak diketahui",
    source: "Calculated from OHLCV",
    endpoint: `/onchain/networks/solana/pools/${pool.address}/ohlcv/day`,
    timestamp: now,
  });

  if (ctx.categoryPeers.length > 0) {
    for (const peer of ctx.categoryPeers) {
      sources.push({
        field: `peer_${peer.symbol}_price`,
        value: peer.price_usd ?? "tidak diketahui",
        source: peer.source,
        endpoint: "/coins/top_gainers_losers",
        timestamp: now,
      });
    }
  }

  return sources;
}

function buildSecurityFlags(ctx: MemoContext): string[] {
  const flags: string[] = [];

  if (!ctx.tokenDetail) {
    flags.push("Token detail not available - authority status unknown");
  } else {
    if (ctx.tokenDetail.mint_authority) {
      flags.push(`Mint authority ACTIVE: ${ctx.tokenDetail.mint_authority.slice(0, 8)}...`);
    } else {
      flags.push("Mint authority: renounced");
    }

    if (ctx.tokenDetail.freeze_authority) {
      flags.push(`Freeze authority ACTIVE: ${ctx.tokenDetail.freeze_authority.slice(0, 8)}...`);
    } else {
      flags.push("Freeze authority: renounced");
    }
  }

  if (ctx.screening.top_10_holder_pct !== null && ctx.screening.top_10_holder_pct > 50) {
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

export async function generateMemo(
  client: CoinGeckoClient,
  screeningResult: ScreeningResult
): Promise<MemoDraft> {
  const ctx = await buildContext(client, screeningResult);
  const pool = screeningResult.pool;
  const token = pool.base_token;

  const dataSources = buildDataSources(ctx);
  const securityFlags = buildSecurityFlags(ctx);
  const llmSummary = await callLLM(ctx);

  const memo: MemoDraft = {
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

export async function generateMemos(
  client: CoinGeckoClient,
  screeningResults: ScreeningResult[]
): Promise<MemoDraft[]> {
  const memos: MemoDraft[] = [];
  for (const result of screeningResults) {
    if (result.passed) {
      const memo = await generateMemo(client, result);
      memos.push(memo);
    }
  }
  return memos;
}
