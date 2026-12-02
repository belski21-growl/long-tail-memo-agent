/**
 * Tests for Memo Generator Module
 * Run with: node --test test/memo.test.ts
 */

import { test } from "node:test";
import assert from "assert";
import { generateMemo, generateMemos } from "../src/memo.ts";
import { CoinGeckoClient } from "../src/coingecko.ts";

// Create a mock client that returns fixture data
function createMockClient() {
  return new CoinGeckoClient({ mode: "fixture" });
}

function createScreeningResult(poolAddress, tokenAddress, passed = true) {
  // Use the correct symbol from fixture for the given token address
  let symbol = "TEST";
  let name = "Test Token";
  if (tokenAddress === "FixToken11111111111111111111111111111111111111") {
    symbol = "FIXT";
    name = "Fixture Token";
  } else if (tokenAddress === "LowLiqToken22222222222222222222222222222222222") {
    symbol = "LOW";
    name = "Low Liquidity Token";
  } else if (tokenAddress === "NewPoolToken33333333333333333333333333333333333") {
    symbol = "NEW";
    name = "New Pool Token";
  } else if (tokenAddress === "OldPoolToken44444444444444444444444444444444444") {
    symbol = "OLD";
    name = "Old Pool Token";
  }
  
  return {
    pool: {
      address: poolAddress,
      name: "TEST / SOL",
      base_token: { address: tokenAddress, name, symbol, decimals: 9 },
      quote_token: { address: "So11111111111111111111111111111111111111112", name: "Wrapped SOL", symbol: "SOL", decimals: 9 },
      reserve_usd: 50000,
      volume_usd_h24: 10000,
      created_at: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
      network: "solana",
      dex: "raydium",
    },
    passed,
    reasons: [],
    liquidity_usd: 50000,
    pool_age_hours: 24,
    mint_authority_renounced: true,
    freeze_authority_renounced: true,
    holder_concentration_pct: 30,
    top_10_holder_pct: 30,
  };
}

test("generateMemo creates valid memo draft", async () => {
  const client = createMockClient();
  // Use fixture token address so memo gets fixture data (symbol FIXT)
  const screening = createScreeningResult(
    "FixPool111111111111111111111111111111111111111",
    "FixToken11111111111111111111111111111111111111"
  );
  
  const memo = await generateMemo(client, screening);
  
  // Check required fields
  assert.ok(memo.id);
  assert.strictEqual(memo.pool_address, "FixPool111111111111111111111111111111111111111");
  assert.strictEqual(memo.token_address, "FixToken11111111111111111111111111111111111111");
  // Fixture token has symbol FIXT
  assert.strictEqual(memo.token_symbol, "FIXT");
  assert.strictEqual(memo.token_name, "Fixture Token");
  assert.ok(memo.timestamp);
  assert.strictEqual(typeof memo.liquidity_usd, "number");
  assert.strictEqual(typeof memo.volume_24h_usd, "number");
  assert.strictEqual(typeof memo.pool_age_hours, "number");
  assert.ok(Array.isArray(memo.category_peers));
  assert.ok(Array.isArray(memo.security_flags));
  assert.ok(Array.isArray(memo.data_sources));
  assert.ok(typeof memo.llm_summary === "string");
  assert.ok(memo.llm_summary.length > 0);
});

test("generateMemo includes cited data sources", async () => {
  const client = createMockClient();
  const screening = createScreeningResult(
    "FixPool111111111111111111111111111111111111111",
    "FixToken11111111111111111111111111111111111111"
  );
  
  const memo = await generateMemo(client, screening);
  
  // Check data sources have required fields
  for (const source of memo.data_sources) {
    assert.ok(source.field);
    assert.ok(source.source);
    assert.ok(source.endpoint);
    assert.ok(source.timestamp);
    // Value can be string, number, or null
  }
  
  // Check specific sources exist
  const fields = memo.data_sources.map(s => s.field);
  assert.ok(fields.includes("pool_address"));
  assert.ok(fields.includes("token_address"));
  assert.ok(fields.includes("liquidity_usd"));
  assert.ok(fields.includes("mint_authority"));
  assert.ok(fields.includes("top_10_holder_pct"));
  assert.ok(fields.includes("price_usd"));
});

test("generateMemo marks missing data as tidak diketahui", async () => {
  const client = createMockClient();
  // Use a token that doesn't have fixture data
  const screening = createScreeningResult(
    "FixPool111111111111111111111111111111111111111",
    "UnknownToken11111111111111111111111111111111111"
  );
  
  const memo = await generateMemo(client, screening);
  
  // Check that missing data is marked
  const mintAuthSource = memo.data_sources.find(s => s.field === "mint_authority");
  assert.ok(mintAuthSource);
  assert.strictEqual(mintAuthSource.value, "tidak diketahui");
  
  const priceSource = memo.data_sources.find(s => s.field === "price_usd");
  assert.ok(priceSource);
  assert.strictEqual(priceSource.value, "tidak diketahui");
});

test("generateMemo includes security flags", async () => {
  const client = createMockClient();
  const screening = createScreeningResult(
    "FixPool111111111111111111111111111111111111111",
    "FixToken11111111111111111111111111111111111111"
  );
  
  const memo = await generateMemo(client, screening);
  
  assert.ok(memo.security_flags.length > 0);
  // Should have mint/freeze authority flags
  const hasMintFlag = memo.security_flags.some(f => f.includes("Mint authority"));
  const hasFreezeFlag = memo.security_flags.some(f => f.includes("Freeze authority"));
  assert.ok(hasMintFlag);
  assert.ok(hasFreezeFlag);
});

test("generateMemos only creates memos for passed screenings", async () => {
  const client = createMockClient();
  const passed = createScreeningResult("FixPool111111111111111111111111111111111111111", "FixToken11111111111111111111111111111111111111", true);
  const failed = createScreeningResult("FixPool222222222222222222222222222222222222222", "LowLiqToken22222222222222222222222222222222222", false);
  
  const memos = await generateMemos(client, [passed, failed]);
  
  assert.strictEqual(memos.length, 1);
  assert.strictEqual(memos[0].token_symbol, "FIXT");
});

test("generateMemo includes category peers", async () => {
  const client = createMockClient();
  const screening = createScreeningResult(
    "FixPool111111111111111111111111111111111111111",
    "FixToken11111111111111111111111111111111111111"
  );
  
  const memo = await generateMemo(client, screening);
  
  assert.ok(memo.category_peers.length > 0);
  for (const peer of memo.category_peers) {
    assert.ok(peer.symbol);
    assert.ok(peer.name);
    assert.ok(peer.source);
  }
});

test("generateMemo llm_summary contains key metrics", async () => {
  const client = createMockClient();
  const screening = createScreeningResult(
    "FixPool111111111111111111111111111111111111111",
    "FixToken11111111111111111111111111111111111111"
  );
  
  const memo = await generateMemo(client, screening);
  
  const summary = memo.llm_summary;
  assert.ok(summary.includes("FIXT"));
  assert.ok(summary.includes("Fixture Token"));
  assert.ok(summary.includes("liquidity"));
  assert.ok(summary.includes("Mint authority"));
  assert.ok(summary.includes("Freeze authority"));
  assert.ok(summary.includes("tidak diketahui") || summary.includes("renounced"));
});

test("generateMemo shows tidak diketahui for unknown top-10 holder pct (LIVE DATA)", async () => {
  // When every live top_holders percentage is null, the memo must say
  // "tidak diketahui", never "0.0%" (verified 2 Des 2026, JOHN memo).
  const client = createMockClient();
  const screening = createScreeningResult(
    "FixPool111111111111111111111111111111111111111",
    "FixToken11111111111111111111111111111111111111"
  );
  screening.top_10_holder_pct = null;
  screening.holder_concentration_pct = null;

  const memo = await generateMemo(client, screening);

  assert.strictEqual(memo.top_10_holder_pct, null);
  const source = memo.data_sources.find(s => s.field === "top_10_holder_pct");
  assert.ok(source);
  assert.strictEqual(source.value, "tidak diketahui");
  assert.ok(memo.llm_summary.includes("Top 10 holders: tidak diketahui"));
  assert.ok(!memo.llm_summary.includes("Top 10 holders: 0.0%"));
});
