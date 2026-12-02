# Memo Desk

Autonomous Solana token due-diligence agent using CoinGecko data. Monitors new pools, screens them with configurable rules, and generates cited due-diligence memos signed by the agent wallet.

## Overview

Memo Desk is an AI agent that:
1. Polls CoinGecko for new Solana pools
2. Screens pools by liquidity, age, mint/freeze authority, holder concentration
3. Generates detailed due-diligence memos with every figure cited to a data source
4. Signs memos with the agent Solana wallet
5. Outputs memos for publishing to feeds (web, X, Telegram)

Built for the Long Tail hackathon (CoinGecko x Superteam, AI Agents track).

## Architecture

```
src/
├── index.ts          # Main entry point, orchestrates the loop
├── types.ts          # TypeScript interfaces
├── coingecko.ts      # CoinGecko API client (fixture + live modes)
├── fixtures/         # Recorded API responses (clearly labeled)
├── screening.ts      # Pool screening rules
├── memo.ts           # Memo generation with cited sources
└── wallet.ts         # Solana keypair generation and signing
```

## Quick Start

### Prerequisites

- Node.js 20+ (uses built-in `fetch`, `crypto`, `--experimental-strip-types`)

### Installation

```bash
# No npm install needed - uses only Node.js built-ins
# TypeScript runs directly with --experimental-strip-types
```

### Configuration

```bash
cp .env.example .env
# Edit .env with your values (optional for fixture mode)
```

### Run (Fase 1 - Fixtures)

```bash
node --experimental-strip-types src/index.ts
```

This runs the full loop using recorded fixture data:
1. Loads 4 fixture pools from `src/fixtures/new_pools.ts`
2. Screens them (2 pass, 2 fail)
3. Generates memos for passed pools
4. Signs memos with agent wallet
5. Saves output to `output/`

### Run (Live Mode)

```bash
# Set in .env:
COINGECKO_MODE=live
COINGECKO_API_KEY=your_key_here
# Then run:
node --experimental-strip-types src/index.ts
```

## CoinGecko API Usage

This agent uses CoinGecko Pro API endpoints:

- `/onchain/networks/solana/new_pools` - New pool discovery
- `/onchain/networks/solana/tokens/{address}/info` - Token metadata, authorities
- `/onchain/networks/solana/tokens/{address}/top_holders` - Holder distribution
- `/onchain/networks/solana/pools/{address}/ohlcv/{timeframe}` - Price history
- `/onchain/networks/solana/pools/{address}/trades` - Recent trades
- `/onchain/simple/networks/solana/token_price/{addresses}` - Current prices
- `/coins/categories` - Category peers
- `/coins/top_gainers_losers` - Trending tokens

All data displayed includes "Data by CoinGecko API" attribution.

## Solana Integration

- **Wallet**: Generates Ed25519 keypair using Node.js built-in `crypto`
- **Signing**: Memos signed with agent wallet (64-byte ed25519 signatures)
- **Format**: Solana-compatible 64-byte secret key (32-byte seed + 32-byte public key)
- **No on-chain transactions** - read-only data access + message signing

## Screening Rules (Configurable)

| Rule | Default | Description |
|------|---------|-------------|
| Min Liquidity | $10,000 | Pool reserve in USD |
| Max Pool Age | 720 hours (30 days) | Exclude stale pools |
| Min Pool Age | 1 hour | Exclude brand new pools |
| Max Top 10 Holder % | 80% | Prevent extreme concentration |
| Mint Authority | Renounced | Must be null |
| Freeze Authority | Renounced | Must be null |

Override via `.env` (see `.env.example`).

## Memo Format

Each memo contains:
- Token identification (address, symbol, name, pool)
- Price, liquidity, volume, pool age
- Mint/freeze authority status
- Top 10 holder concentration
- Category peers for comparison
- Security flags
- **Cited data sources** for every figure (endpoint, timestamp)
- LLM summary (stub in Fase 1)
- Agent wallet signature

Missing data is explicitly marked "tidak diketahui" (Indonesian for "unknown").

## Testing

```bash
# Run all tests
node --test test/*.test.ts

# Run specific test file
node --test test/screening.test.ts
node --test test/wallet.test.ts
node --test test/memo.test.ts
node --test test/coingecko.test.ts
node --test test/integration.test.ts
```

## Output

Memos saved to `output/`:
- `memo_{SYMBOL}_{id}.json` - Individual memo drafts
- `run_summary.json` - Run summary with counts

## Development

### Fixtures

All fixture files in `src/fixtures/` are clearly labeled:
- `// FIXTURE: Recorded CoinGecko ... response`
- `// Label: FIXTURE - not live data`

Never fabricate data. Claims without data are marked "tidak diketahui".

### Adding Live API Support

The `CoinGeckoClient` class supports both modes:
- `mode: "fixture"` - Uses recorded fixtures (Fase 1)
- `mode: "live"` - Calls real CoinGecko Pro API (Fase 2+)

Set `COINGECKO_MODE=live` and `COINGECKO_API_KEY` in `.env`.

### LLM Integration (Fase 2)

Replace `callStubLLM` in `src/memo.ts` with real LLM call:
- Set `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL` in `.env`
- Use OpenAI-compatible endpoint (DeepSeek V4.1 Flash recommended)

## Security

- **Never commit `.env`** - Contains wallet secret key
- **`.env.example`** has dummy values only
- **Fixtures only** in Fase 1 - No live API keys needed
- **Read-only on-chain** - No transactions, no private key exposure beyond signing

## License

MIT

## Attribution

Data by CoinGecko API. Built for Long Tail hackathon (CoinGecko x Superteam).
