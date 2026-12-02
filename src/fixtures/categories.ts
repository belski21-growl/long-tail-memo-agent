/**
 * FIXTURE: Recorded CoinGecko /coins/categories and /coins/top_gainers_losers responses
 * Source: Builder Kit recipe "market-agent" example response
 * Label: FIXTURE - not live data
 */
export const categoriesFixture = {
  data: [
    { id: "meme", name: "Meme", market_cap: 25000000000, volume_24h: 5000000000, top_3_coins: ["WIF", "BONK", "POPCAT"] },
    { id: "defi", name: "DeFi", market_cap: 45000000000, volume_24h: 3000000000, top_3_coins: ["JUP", "RAY", "ORCA"] },
    { id: "ai", name: "AI", market_cap: 12000000000, volume_24h: 2000000000, top_3_coins: ["RENDER", "FET", "AKT"] },
    { id: "gaming", name: "Gaming", market_cap: 8000000000, volume_24h: 1500000000, top_3_coins: ["STAR", "ATLAS", "AURY"] },
  ],
};

export const topGainersLosersFixture = {
  data: {
    gainers: [
      { id: "fix-token", symbol: "FIXT", name: "Fixture Token", price_usd: 0.006, change_24h: 45.2, volume_24h: 12000, market_cap: 4800000 },
      { id: "new-pool-token", symbol: "NEW", name: "New Pool Token", price_usd: 0.0015, change_24h: 30.5, volume_24h: 45000, market_cap: 1350000 },
    ],
    losers: [
      { id: "old-pool-token", symbol: "OLD", name: "Old Pool Token", price_usd: 0.055, change_24h: -5.2, volume_24h: 200000, market_cap: 52250000 },
    ],
  },
};

export const tokenPriceFixture = {
  "FixToken11111111111111111111111111111111111111": { usd: 0.006 },
  "LowLiqToken22222222222222222222222222222222222": { usd: 0.001 },
  "NewPoolToken33333333333333333333333333333333333": { usd: 0.01 },
  "OldPoolToken44444444444444444444444444444444444": { usd: 0.05 },
};
