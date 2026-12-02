/**
 * FIXTURE: Recorded CoinGecko /onchain/networks/solana/tokens/{address}/info response
 * Source: Builder Kit recipe "market-agent" example response
 * Label: FIXTURE - not live data
 */
export const tokenDetailFixtures = {
  "FixToken11111111111111111111111111111111111111": {
    data: {
      address: "FixToken11111111111111111111111111111111111111",
      name: "Fixture Token",
      symbol: "FIXT",
      decimals: 9,
      description: "A fixture token for testing Memo Desk agent",
      website: "https://fixture.example.com",
      twitter: "https://twitter.com/fixturetoken",
      telegram: "https://t.me/fixturetoken",
      discord: "https://discord.gg/fixturetoken",
      mint_authority: null,
      freeze_authority: null,
      total_supply: "1000000000000000000",
      circulating_supply: "800000000000000000",
    },
  },
  "LowLiqToken22222222222222222222222222222222222": {
    data: {
      address: "LowLiqToken22222222222222222222222222222222222",
      name: "Low Liquidity Token",
      symbol: "LOW",
      decimals: 9,
      description: "Low liquidity test token",
      website: null,
      twitter: null,
      telegram: null,
      discord: null,
      mint_authority: "MintAuthority11111111111111111111111111111111111",
      freeze_authority: "FreezeAuthority1111111111111111111111111111111111",
      total_supply: "1000000000000000000",
      circulating_supply: "500000000000000000",
    },
  },
  "NewPoolToken33333333333333333333333333333333333": {
    data: {
      address: "NewPoolToken33333333333333333333333333333333333",
      name: "New Pool Token",
      symbol: "NEW",
      decimals: 9,
      description: "Brand new pool token",
      website: "https://newpool.example.com",
      twitter: "https://twitter.com/newpool",
      telegram: null,
      discord: null,
      mint_authority: null,
      freeze_authority: null,
      total_supply: "1000000000000000000",
      circulating_supply: "900000000000000000",
    },
  },
  "OldPoolToken44444444444444444444444444444444444": {
    data: {
      address: "OldPoolToken44444444444444444444444444444444444",
      name: "Old Pool Token",
      symbol: "OLD",
      decimals: 9,
      description: "Established token with old pool",
      website: "https://oldpool.example.com",
      twitter: "https://twitter.com/oldpool",
      telegram: "https://t.me/oldpool",
      discord: "https://discord.gg/oldpool",
      mint_authority: null,
      freeze_authority: null,
      total_supply: "1000000000000000000",
      circulating_supply: "950000000000000000",
    },
  },
};
