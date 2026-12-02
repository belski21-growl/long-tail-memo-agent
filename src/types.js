/**
 * Core types for Memo Desk agent (JSDoc for runtime compatibility)
 * Fixtures are clearly labeled as such - never fabricate data
 * This file provides type definitions via JSDoc only.
 * Import this file to make types available for JSDoc in other files.
 */

// Empty export to make this an ES module
export const types = "Memo Desk Types";

/**
 * @typedef {Object} CoinGeckoPool
 * @property {string} address
 * @property {string} name
 * @property {TokenInfo} base_token
 * @property {TokenInfo} quote_token
 * @property {number} reserve_usd
 * @property {number} volume_usd_h24
 * @property {string} created_at
 * @property {string} network
 * @property {string} dex
 */

/**
 * @typedef {Object} TokenInfo
 * @property {string} address
 * @property {string} name
 * @property {string} symbol
 * @property {number} decimals
 * @property {number} [price_usd]
 */

/**
 * @typedef {Object} TokenDetail
 * @property {string} address
 * @property {string} name
 * @property {string} symbol
 * @property {number} decimals
 * @property {string} [description]
 * @property {string} [website]
 * @property {string} [twitter]
 * @property {string} [telegram]
 * @property {string} [discord]
 * @property {string|null} [mint_authority]
 * @property {string|null} [freeze_authority]
 * @property {string} [total_supply]
 * @property {string} [circulating_supply]
 */

/**
 * @typedef {Object} TopHolders
 * @property {string} address
 * @property {HolderInfo[]} holders
 */

/**
 * @typedef {Object} HolderInfo
 * @property {string} address
 * @property {string} amount
 * @property {number} percentage
 * @property {number} rank
 */

/**
 * @typedef {Object} OHLCVData
 * @property {number} timestamp
 * @property {number} open
 * @property {number} high
 * @property {number} low
 * @property {number} close
 * @property {number} volume
 */

/**
 * @typedef {Object} PoolTrades
 * @property {Trade[]} trades
 */

/**
 * @typedef {Object} Trade
 * @property {string} timestamp
 * @property {string} tx_hash
 * @property {'buy'|'sell'} side
 * @property {number} amount_usd
 * @property {string} base_amount
 * @property {string} quote_amount
 * @property {number} price_usd
 */

/**
 * @typedef {Object} MegaFilterParams
 * @property {string} network
 * @property {number} [min_liquidity_usd]
 * @property {number} [max_liquidity_usd]
 * @property {number} [min_volume_usd_h24]
 * @property {number} [max_volume_usd_h24]
 * @property {number} [min_pool_age_days]
 * @property {number} [max_pool_age_days]
 * @property {string[]} [dex_ids]
 * @property {string[]} [token_addresses]
 * @property {number} [page]
 * @property {number} [page_size]
 */

/**
 * @typedef {Object} ScreeningResult
 * @property {CoinGeckoPool} pool
 * @property {boolean} passed
 * @property {string[]} reasons
 * @property {number} liquidity_usd
 * @property {number} pool_age_hours
 * @property {boolean} mint_authority_renounced
 * @property {boolean} freeze_authority_renounced
 * @property {number} holder_concentration_pct
 * @property {number} top_10_holder_pct
 */

/**
 * @typedef {Object} MemoDraft
 * @property {string} id
 * @property {string} pool_address
 * @property {string} token_address
 * @property {string} token_symbol
 * @property {string} token_name
 * @property {string} timestamp
 * @property {number|null} price_usd
 * @property {number|null} price_change_24h
 * @property {number} liquidity_usd
 * @property {number} volume_24h_usd
 * @property {number} pool_age_hours
 * @property {string|null} mint_authority
 * @property {string|null} freeze_authority
 * @property {number} top_10_holder_pct
 * @property {number} holder_count
 * @property {CategoryPeer[]} category_peers
 * @property {string[]} security_flags
 * @property {DataSource[]} data_sources
 * @property {string} llm_summary
 * @property {string} [signature]
 */

/**
 * @typedef {Object} CategoryPeer
 * @property {string} symbol
 * @property {string} name
 * @property {number|null} price_usd
 * @property {number|null} market_cap_usd
 * @property {number|null} volume_24h_usd
 * @property {number|null} liquidity_usd
 * @property {string} source
 */

/**
 * @typedef {Object} DataSource
 * @property {string} field
 * @property {string|number|null} value
 * @property {string} source
 * @property {string} endpoint
 * @property {string} timestamp
 */

/**
 * @typedef {Object} AgentWallet
 * @property {string} publicKey
 * @property {string} secretKeyBase64
 */
