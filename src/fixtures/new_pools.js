/**
 * FIXTURE: Recorded CoinGecko /onchain/networks/solana/new_pools response
 * Source: Builder Kit recipe "market-agent" example response
 * Label: FIXTURE - not live data
 * Retrieved: 2026-12-02 (simulated for Fase 1 development)
 */
export const newPoolsFixture = {
  data: [
    {
      address: "FixPool111111111111111111111111111111111111111",
      name: "FIXTURE_TOKEN / SOL",
      base_token: {
        address: "FixToken11111111111111111111111111111111111111",
        name: "Fixture Token",
        symbol: "FIXT",
        decimals: 9,
      },
      quote_token: {
        address: "So11111111111111111111111111111111111111112",
        name: "Wrapped SOL",
        symbol: "SOL",
        decimals: 9,
      },
      reserve_usd: 52000,
      volume_usd_h24: 12000,
      created_at: "2026-12-01T10:30:00Z",
      network: "solana",
      dex: "raydium",
    },
    {
      address: "FixPool222222222222222222222222222222222222222",
      name: "LOW_LIQ / SOL",
      base_token: {
        address: "LowLiqToken22222222222222222222222222222222222",
        name: "Low Liquidity Token",
        symbol: "LOW",
        decimals: 9,
      },
      quote_token: {
        address: "So11111111111111111111111111111111111111112",
        name: "Wrapped SOL",
        symbol: "SOL",
        decimals: 9,
      },
      reserve_usd: 500,
      volume_usd_h24: 100,
      created_at: "2026-12-01T12:00:00Z",
      network: "solana",
      dex: "orca",
    },
    {
      address: "FixPool333333333333333333333333333333333333333",
      name: "NEW_POOL / SOL",
      base_token: {
        address: "NewPoolToken33333333333333333333333333333333333",
        name: "New Pool Token",
        symbol: "NEW",
        decimals: 9,
      },
      quote_token: {
        address: "So11111111111111111111111111111111111111112",
        name: "Wrapped SOL",
        symbol: "SOL",
        decimals: 9,
      },
      reserve_usd: 150000,
      volume_usd_h24: 45000,
      created_at: "2026-12-01T14:45:00Z",
      network: "solana",
      dex: "raydium",
    },
    {
      address: "FixPool444444444444444444444444444444444444444",
      name: "OLD_POOL / SOL",
      base_token: {
        address: "OldPoolToken44444444444444444444444444444444444",
        name: "Old Pool Token",
        symbol: "OLD",
        decimals: 9,
      },
      quote_token: {
        address: "So11111111111111111111111111111111111111112",
        name: "Wrapped SOL",
        symbol: "SOL",
        decimals: 9,
      },
      reserve_usd: 500000,
      volume_usd_h24: 200000,
      created_at: "2026-01-15T08:00:00Z",
      network: "solana",
      dex: "raydium",
    },
  ],
  meta: {
    page: 1,
    page_size: 20,
    total: 4,
  },
};
