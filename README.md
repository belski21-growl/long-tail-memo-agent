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
├── wallet.ts         # Solana keypair generation and signing
├── llm.ts            # Real LLM integration (OpenAI-compatible)
├── publisher.ts      # X/Telegram publishing (stub)
├── scheduler.ts      # Continuous polling loop
├── validation.ts     # Env validation + error handling
└── feed.ts           # Web feed UI server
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
# Single run
npm start
# or
node --experimental-strip-types src/index.ts
```

This runs the full loop using recorded fixture data:
1. Loads 4 fixture pools from `src/fixtures/new_pools.ts`
2. Screens them (1 passes with default config)
3. Generates memo for passed pool
4. Signs memo with agent wallet
5. Saves output to `output/`

### Run Feed UI

```bash
# Start web server
npm run feed
# or
node --experimental-strip-types src/feed.ts

# Open in browser
# http://localhost:3000
# Live public feed: https://belski21-growl.github.io/long-tail-memo-agent/
```

![Live feed, top: Memo Desk header and Buffett memo](docs/feed-live-top.png)

*Live public feed (2 Dec 2026): Memo Desk header and the Buffett memo. Holder concentration shows "Tidak diketahui" when the CoinGecko API returns null percentages, never a fake 0.0%.*

![Live feed, green cat memo source data](docs/feed-live-sources.png)

*Live public feed (2 Dec 2026): the green cat memo's Source Data section. Every figure cites the CoinGecko endpoint it came from, including top_10_holder_pct: tidak diketahui.*

### Run Scheduler (Continuous)

```bash
# Fixture mode (default)
npm run scheduler
# or
node --experimental-strip-types src/scheduler.ts

# Live mode (requires API keys)
COINGECKO_MODE=live COINGECKO_API_KEY=xxx LLM_BASE_URL=xxx LLM_API_KEY=xxx node --experimental-strip-types src/scheduler.ts
```

Environment variables for scheduler:
- `POLL_INTERVAL_MS` - Interval between runs (default: 300000 = 5 minutes)
- `RUN_ONCE=true` - Run once and exit

### Run with Live APIs

```bash
# Set in .env:
COINGECKO_MODE=live
COINGECKO_API_KEY=your_analyst_key
LLM_BASE_URL=https://api.deepseek.com/v1
LLM_API_KEY=your_llm_key
LLM_MODEL=deepseek-chat

# Then run:
node --experimental-strip-types src/index.ts
```

## Live Mode

### How to run live

1. Obtain a CoinGecko Analyst API key (via Tally application, key plan "Other", 500 req/min)
2. Obtain an LLM endpoint (OpenAI-compatible, e.g., DeepSeek V4.1 Flash)
3. Set environment variables:
   ```bash
   export COINGECKO_MODE=live
   export COINGECKO_API_KEY=your_analyst_key
   export LLM_BASE_URL=https://api.deepseek.com/v1
   export LLM_API_KEY=your_llm_key
   export LLM_MODEL=deepseek-v4.1-flash-free
   ```
4. Run the agent:
   ```bash
   node --experimental-strip-types src/index.ts
   ```

### What is already verified live

- **New pools endpoint** (`/onchain/networks/solana/new_pools`): JSON:API response successfully mapped to internal `CoinGeckoPool` type using `mapLivePoolToInternal()`. Verified with real snapshot of 20 pools from 2026-12-02 (pump-fun, pumpswap DEXes). Incomplete pools are marked FAIL with clear reasons, no crash.
- **Mode label**: Live mode correctly prints "Live (CoinGecko API + real LLM)" or "Live (CoinGecko API + stub LLM)" instead of "Fase 1 (fixtures + stub LLM)".
- **Validation**: Live mode validation accepts stub LLM (warns only) so live CoinGecko can be tested without LLM key.
- **Tests**: Live mapping tests (`test/live-mapping.test.ts`) use the real 20-pool snapshot labeled as LIVE DATA, not a fixture. All 7 test files pass (70 individual tests).

### Live endpoint mapping status

| Endpoint | Fixture shape | Live shape | Mapping status |
|----------|---------------|------------|----------------|
| `/new_pools` | Flat `base_token` object | JSON:API with `relationships.base_token.data.id` + `attributes` | Mapped (live verified 2 Des 2026) |
| `/tokens/{address}/info` | Flat `data` object | JSON:API `data.attributes` (mint_authority, freeze_authority as "no" or address, websites[], twitter_handle, telegram_handle, discord_url) | Mapped (live verified 2 Des 2026) |
| `/tokens/{address}/top_holders` | Flat `data.holders[]` | JSON:API `data.attributes.holders[]` (percentage can be null) | Mapped (live verified 2 Des 2026) |
| `/pools/{address}/ohlcv/{timeframe}` | Flat `data[]` of candles | JSON:API `data.attributes.ohlcv_list` (timeframe day works, 1h errors) | Mapped (live verified 2 Des 2026) |
| `/pools/{address}/trades` | Flat `data.trades[]` | JSON:API resource array in `data[]` with attributes | Mapped (live verified 2 Des 2026) |
| `/simple/token_price` | Flat object | JSON:API `data.attributes.token_prices` (string prices) | Mapped (live verified 2 Des 2026) |
| `/coins/categories` | Flat `data[]` | JSON:API array of category objects | Mapped (live verified 2 Des 2026) |
| `/coins/top_gainers_losers` | Flat `data.gainers/losers` | JSON:API `top_gainers[]`/`top_losers[]` with usd, usd_24h_vol, usd_24h_change (requires vs_currency=usd) | Mapped (live verified 2 Des 2026) |

Live run 2 Des (exit 0, 20 pools, 0 memos) proved the gap: every pool fails screening with "Mint authority not renounced" and "Holder data fetch failed" because the token_info and top_holders responses are read at the wrong level. The data exists in `attributes`, only the mapping is missing.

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

Live mode includes rate limiting (default 1 req/sec) and automatic retry with exponential backoff for 429/5xx errors.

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
| Max Top 10 Holder % | 95% | Prevent extreme concentration |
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
- LLM summary (real LLM or stub)
- Agent wallet signature

Missing data is explicitly marked "tidak diketahui" (Indonesian for "unknown").

## Publishing (Stub)

X and Telegram publishing modules are built as stubs in `src/publisher.ts`. 

**NEVER posts anything until user picks a channel.**

To enable:
1. Set `PUBLISH_CHANNEL=x` or `telegram` in `.env`
2. Configure required credentials (see `.env.example`)
3. The agent will post memos after generation

## Testing

```bash
# Run all tests
npm test

# Run specific test file
node --test test/screening.test.ts
node --test test/wallet.test.ts
node --test test/memo.test.ts
node --test test/coingecko.test.ts
node --test test/integration.test.ts
node --test test/live-mapping.test.ts
node --test test/live-endpoints.test.ts
```

## Fixtures

All fixture files in `src/fixtures/` are clearly labeled:
- `// FIXTURE: Recorded CoinGecko ... response`
- `// Label: FIXTURE - not live data`

Never fabricate data. Claims without data are marked "tidak diketahui".

## Security

- **Never commit `.env`** - Contains wallet secret key
- **`.env.example`** has dummy values only
- **Fixtures only** in Fase 1 - No live API keys needed
- **Read-only on-chain** - No transactions, no private key exposure beyond signing

## Development

### Adding Live API Support

The `CoinGeckoClient` class supports both modes:
- `mode: "fixture"` - Uses recorded fixtures (Fase 1)
- `mode: "live"` - Calls real CoinGecko Pro API (Fase 2+)

Set `COINGECKO_MODE=live` and `COINGECKO_API_KEY` in `.env`.

### LLM Integration

Replace `callStubLLM` in `src/llm.ts` with real LLM call:
- Set `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL` in `.env`
- Use OpenAI-compatible endpoint (DeepSeek V4.1 Flash recommended)

### Adding Publishing Channel

Implement `publishMemo` in `src/publisher.ts`:
- X: POST to `https://api.twitter.com/2/tweets`
- Telegram: POST to `https://api.telegram.org/bot<token>/sendMessage`

## License

MIT

## Attribution

Data by CoinGecko API. Built for Long Tail hackathon (CoinGecko x Superteam).

## Reused Code Disclosure

Per program rules, the following patterns were reused from previous work:
- Listings Desk feed UI style (visual layout, metric cards, source citations)
- IDRX verification-before-action pattern (validate env before live operations)
- AgentProof signing pattern (deterministic memo signing with Ed25519)
