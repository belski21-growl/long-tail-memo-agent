/**
 * FIXTURE: Recorded CoinGecko /onchain/networks/solana/pools/{address}/trades response
 * Source: Builder Kit recipe "market-agent" example response
 * Label: FIXTURE - not live data
 */
export const tradesFixtures = {
  "FixPool111111111111111111111111111111111111111": {
    data: {
      trades: [
        { timestamp: "2026-12-01T15:30:00Z", tx_hash: "tx111111111111111111111111111111111111111111111111111111111111111", side: "buy", amount_usd: 5000, base_amount: "1000000000", quote_amount: "5", price_usd: 0.005 },
        { timestamp: "2026-12-01T15:45:00Z", tx_hash: "tx222222222222222222222222222222222222222222222222222222222222222", side: "buy", amount_usd: 3000, base_amount: "600000000", quote_amount: "3", price_usd: 0.005 },
        { timestamp: "2026-12-01T16:00:00Z", tx_hash: "tx333333333333333333333333333333333333333333333333333333333333333", side: "sell", amount_usd: 2000, base_amount: "400000000", quote_amount: "2", price_usd: 0.005 },
        { timestamp: "2026-12-01T16:15:00Z", tx_hash: "tx444444444444444444444444444444444444444444444444444444444444444", side: "buy", amount_usd: 4000, base_amount: "700000000", quote_amount: "3.5", price_usd: 0.005 },
      ],
    },
  },
  "FixPool333333333333333333333333333333333333333": {
    data: {
      trades: [
        { timestamp: "2026-12-01T15:00:00Z", tx_hash: "tx555555555555555555555555555555555555555555555555555555555555555", side: "buy", amount_usd: 10000, base_amount: "10000000000", quote_amount: "10", price_usd: 0.001 },
        { timestamp: "2026-12-01T15:30:00Z", tx_hash: "tx666666666666666666666666666666666666666666666666666666666666666", side: "buy", amount_usd: 15000, base_amount: "12000000000", quote_amount: "12", price_usd: 0.001 },
        { timestamp: "2026-12-01T16:00:00Z", tx_hash: "tx777777777777777777777777777777777777777777777777777777777777777", side: "sell", amount_usd: 5000, base_amount: "4000000000", quote_amount: "4", price_usd: 0.001 },
      ],
    },
  },
  "FixPool444444444444444444444444444444444444444": {
    data: {
      trades: [
        { timestamp: "2026-12-01T14:00:00Z", tx_hash: "tx888888888888888888888888888888888888888888888888888888888888888", side: "buy", amount_usd: 50000, base_amount: "1000000000", quote_amount: "50", price_usd: 0.05 },
        { timestamp: "2026-12-01T14:30:00Z", tx_hash: "tx999999999999999999999999999999999999999999999999999999999999999", side: "sell", amount_usd: 30000, base_amount: "600000000", quote_amount: "30", price_usd: 0.05 },
        { timestamp: "2026-12-01T15:00:00Z", tx_hash: "txAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA", side: "buy", amount_usd: 40000, base_amount: "800000000", quote_amount: "40", price_usd: 0.05 },
      ],
    },
  },
};
