/**
 * Screening Module
 * Rules: minimum liquidity, mint/freeze authority, pool age
 * All claims without data are marked "tidak diketahui"
 */

import { CoinGeckoClient } from "./coingecko.ts";
import type { CoinGeckoPool, TokenDetail, TopHolders, ScreeningResult } from "./types.ts";

export interface ScreeningConfig {
  minLiquidityUsd: number;
  maxPoolAgeHours: number;
  minPoolAgeHours: number;
  maxTop10HolderPct: number;
  requireMintAuthorityRenounced: boolean;
  requireFreezeAuthorityRenounced: boolean;
}

export const DEFAULT_SCREENING_CONFIG: ScreeningConfig = {
  minLiquidityUsd: 10000,
  maxPoolAgeHours: 720, // 30 days
  minPoolAgeHours: 1,   // at least 1 hour old
  maxTop10HolderPct: 80,
  requireMintAuthorityRenounced: true,
  requireFreezeAuthorityRenounced: true,
};

function getEnvNumber(key: string, defaultValue: number): number {
  const val = process.env[key];
  if (val === undefined || val === "") return defaultValue;
  const parsed = Number(val);
  return isNaN(parsed) ? defaultValue : parsed;
}

function getEnvBool(key: string, defaultValue: boolean): boolean {
  const val = process.env[key];
  if (val === undefined || val === "") return defaultValue;
  return val.toLowerCase() === "true";
}

export function loadScreeningConfigFromEnv(): ScreeningConfig {
  return {
    minLiquidityUsd: getEnvNumber("MIN_LIQUIDITY_USD", DEFAULT_SCREENING_CONFIG.minLiquidityUsd),
    maxPoolAgeHours: getEnvNumber("MAX_POOL_AGE_HOURS", DEFAULT_SCREENING_CONFIG.maxPoolAgeHours),
    minPoolAgeHours: getEnvNumber("MIN_POOL_AGE_HOURS", DEFAULT_SCREENING_CONFIG.minPoolAgeHours),
    maxTop10HolderPct: getEnvNumber("MAX_TOP10_HOLDER_PCT", DEFAULT_SCREENING_CONFIG.maxTop10HolderPct),
    requireMintAuthorityRenounced: getEnvBool("REQUIRE_MINT_AUTHORITY_RENOUNCED", DEFAULT_SCREENING_CONFIG.requireMintAuthorityRenounced),
    requireFreezeAuthorityRenounced: getEnvBool("REQUIRE_FREEZE_AUTHORITY_RENOUNCED", DEFAULT_SCREENING_CONFIG.requireFreezeAuthorityRenounced),
  };
}

// Re-export types for other modules
export type { ScreeningResult };

export async function screenPool(
  client: CoinGeckoClient,
  pool: CoinGeckoPool,
  config: ScreeningConfig = DEFAULT_SCREENING_CONFIG
): Promise<ScreeningResult> {
  const reasons: string[] = [];
  let passed = true;

  // 1. Check liquidity
  const liquidityUsd = pool.reserve_usd ?? 0;
  if (liquidityUsd < config.minLiquidityUsd) {
    passed = false;
    reasons.push(`Liquidity $${liquidityUsd} below minimum $${config.minLiquidityUsd}`);
  }

  // 2. Check pool age
  const createdAt = new Date(pool.created_at).getTime();
  const now = Date.now();
  const poolAgeHours = (now - createdAt) / (1000 * 60 * 60);
  
  if (poolAgeHours < config.minPoolAgeHours) {
    passed = false;
    reasons.push(`Pool age ${poolAgeHours.toFixed(1)}h below minimum ${config.minPoolAgeHours}h`);
  }
  if (poolAgeHours > config.maxPoolAgeHours) {
    passed = false;
    reasons.push(`Pool age ${poolAgeHours.toFixed(1)}h exceeds maximum ${config.maxPoolAgeHours}h`);
  }

  // 3. Fetch token details for authority checks
  let mintAuthorityRenounced = false;
  let freezeAuthorityRenounced = false;
  let tokenDetail: TokenDetail | null = null;
  
  try {
    tokenDetail = await client.getTokenDetailUnified(pool.base_token.address);
    if (tokenDetail) {
      mintAuthorityRenounced = tokenDetail.mint_authority === null;
      freezeAuthorityRenounced = tokenDetail.freeze_authority === null;
      
      if (config.requireMintAuthorityRenounced && !mintAuthorityRenounced) {
        passed = false;
        reasons.push("Mint authority not renounced");
      }
      if (config.requireFreezeAuthorityRenounced && !freezeAuthorityRenounced) {
        passed = false;
        reasons.push("Freeze authority not renounced");
      }
    } else {
      reasons.push("Token detail not available - authority status tidak diketahui");
    }
  } catch {
    reasons.push("Token detail fetch failed - authority status tidak diketahui");
  }

  // 4. Check holder concentration
  let top10HolderPct: number | null = null;
  let holderCount = 0;
  
  try {
    const holders = await client.getTopHoldersUnified(pool.base_token.address);
    if (holders && holders.holders.length > 0) {
      holderCount = holders.holders.length;
      const top10 = holders.holders.slice(0, 10);
      
      // Sum only non-null percentages (LIVE DATA: percentage can be null)
      const nonNullPercentages = top10
        .map(h => h.percentage)
        .filter((p): p is number => p !== null);
      
      if (nonNullPercentages.length > 0) {
        top10HolderPct = nonNullPercentages.reduce((sum, p) => sum + p, 0);
        
        if (top10HolderPct !== null && top10HolderPct > config.maxTop10HolderPct) {
          passed = false;
          reasons.push(`Top 10 holders own ${top10HolderPct.toFixed(1)}% (max ${config.maxTop10HolderPct}%)`);
        }
      } else {
        // All percentages are null - concentration unknown, don't fail pool
        reasons.push("Holder percentage data not available - concentration tidak diketahui");
      }
    } else {
      reasons.push("Holder data not available - concentration tidak diketahui");
    }
  } catch {
    reasons.push("Holder data fetch failed - concentration tidak diketahui");
  }

  return {
    pool,
    passed,
    reasons,
    liquidity_usd: liquidityUsd,
    pool_age_hours: poolAgeHours,
    mint_authority_renounced: mintAuthorityRenounced,
    freeze_authority_renounced: freezeAuthorityRenounced,
    holder_concentration_pct: top10HolderPct,
    top_10_holder_pct: top10HolderPct,
  };
}

export async function screenPools(
  client: CoinGeckoClient,
  pools: CoinGeckoPool[],
  config: ScreeningConfig = DEFAULT_SCREENING_CONFIG
): Promise<ScreeningResult[]> {
  const results: ScreeningResult[] = [];
  for (const pool of pools) {
    const result = await screenPool(client, pool, config);
    results.push(result);
  }
  return results;
}

export function getPassedPools(results: ScreeningResult[]): ScreeningResult[] {
  return results.filter(r => r.passed);
}
