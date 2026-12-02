/**
 * Screening Module
 * Rules: minimum liquidity, mint/freeze authority, pool age
 * All claims without data are marked "tidak diketahui"
 */

import { CoinGeckoClient } from "./coingecko.js";

/**
 * @typedef {Object} ScreeningConfig
 * @property {number} minLiquidityUsd
 * @property {number} maxPoolAgeHours
 * @property {number} minPoolAgeHours
 * @property {number} maxTop10HolderPct
 * @property {boolean} requireMintAuthorityRenounced
 * @property {boolean} requireFreezeAuthorityRenounced
 */

/** @type {ScreeningConfig} */
export const DEFAULT_SCREENING_CONFIG = {
  minLiquidityUsd: 10000,
  maxPoolAgeHours: 720, // 30 days
  minPoolAgeHours: 1,   // at least 1 hour old
  maxTop10HolderPct: 80,
  requireMintAuthorityRenounced: true,
  requireFreezeAuthorityRenounced: true,
};

/**
 * @param {CoinGeckoClient} client
 * @param {CoinGeckoPool} pool
 * @param {ScreeningConfig} [config]
 * @returns {Promise<ScreeningResult>}
 */
export async function screenPool(client, pool, config = DEFAULT_SCREENING_CONFIG) {
  /** @type {string[]} */
  const reasons = [];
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
  /** @type {TokenDetail|null} */
  let tokenDetail = null;
  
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
  let top10HolderPct = 0;
  let holderCount = 0;
  
  try {
    /** @type {TopHolders|null} */
    const holders = await client.getTopHoldersUnified(pool.base_token.address);
    if (holders && holders.holders.length > 0) {
      holderCount = holders.holders.length;
      const top10 = holders.holders.slice(0, 10);
      top10HolderPct = top10.reduce((sum, h) => sum + h.percentage, 0);
      
      if (top10HolderPct > config.maxTop10HolderPct) {
        passed = false;
        reasons.push(`Top 10 holders own ${top10HolderPct.toFixed(1)}% (max ${config.maxTop10HolderPct}%)`);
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

/**
 * @param {CoinGeckoClient} client
 * @param {CoinGeckoPool[]} pools
 * @param {ScreeningConfig} [config]
 * @returns {Promise<ScreeningResult[]>}
 */
export async function screenPools(client, pools, config = DEFAULT_SCREENING_CONFIG) {
  /** @type {ScreeningResult[]} */
  const results = [];
  for (const pool of pools) {
    const result = await screenPool(client, pool, config);
    results.push(result);
  }
  return results;
}

/**
 * @param {ScreeningResult[]} results
 * @returns {ScreeningResult[]}
 */
export function getPassedPools(results) {
  return results.filter(r => r.passed);
}
