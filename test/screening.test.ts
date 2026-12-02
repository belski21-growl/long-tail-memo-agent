/**
 * Tests for Screening Module
 * Run with: node --test test/screening.test.ts
 */

import { test } from "node:test";
import assert from "assert";
import { screenPool, getPassedPools, DEFAULT_SCREENING_CONFIG } from "../src/screening.ts";
import { CoinGeckoClient } from "../src/coingecko.ts";

// Create a mock client that returns fixture data
function createMockClient() {
  const client = new CoinGeckoClient({ mode: "fixture" });
  return client;
}

// Test pool data
function createTestPool(overrides = {}) {
  return {
    address: "TestPool111111111111111111111111111111111111111",
    name: "TEST / SOL",
    base_token: {
      address: "TestToken11111111111111111111111111111111111111",
      name: "Test Token",
      symbol: "TEST",
      decimals: 9,
    },
    quote_token: {
      address: "So11111111111111111111111111111111111111112",
      name: "Wrapped SOL",
      symbol: "SOL",
      decimals: 9,
    },
    reserve_usd: 50000,
    volume_usd_h24: 10000,
    created_at: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(), // 24 hours ago
    network: "solana",
    dex: "raydium",
    ...overrides,
  };
}

// Config with higher holder concentration threshold for FIXT fixture (90%)
const FIXTURE_CONFIG = {
  ...DEFAULT_SCREENING_CONFIG,
  maxTop10HolderPct: 95,
};

test("screenPool passes with good pool", async () => {
  const client = createMockClient();
  const pool = createTestPool({
    reserve_usd: 50000,
    base_token: { ...createTestPool().base_token, address: "FixToken11111111111111111111111111111111111111" },
  });
  
  const result = await screenPool(client, pool, FIXTURE_CONFIG);
  
  assert.strictEqual(result.passed, true);
  assert.strictEqual(result.liquidity_usd, 50000);
  assert.ok(result.pool_age_hours > 0);
  assert.ok(result.mint_authority_renounced);
  assert.ok(result.freeze_authority_renounced);
});

test("screenPool fails on low liquidity", async () => {
  const client = createMockClient();
  const pool = createTestPool({
    reserve_usd: 500, // Below 10000 minimum
    base_token: { ...createTestPool().base_token, address: "FixToken11111111111111111111111111111111111111" },
  });
  
  const result = await screenPool(client, pool, DEFAULT_SCREENING_CONFIG);
  
  assert.strictEqual(result.passed, false);
  assert.ok(result.reasons.some(r => r.includes("Liquidity")));
});

test("screenPool fails on mint authority not renounced", async () => {
  const client = createMockClient();
  const pool = createTestPool({
    base_token: { ...createTestPool().base_token, address: "LowLiqToken22222222222222222222222222222222222" }, // Has mint authority
  });
  
  const result = await screenPool(client, pool, DEFAULT_SCREENING_CONFIG);
  
  assert.strictEqual(result.passed, false);
  assert.ok(result.reasons.some(r => r.includes("Mint authority")));
});

test("screenPool fails on freeze authority not renounced", async () => {
  const client = createMockClient();
  const pool = createTestPool({
    base_token: { ...createTestPool().base_token, address: "LowLiqToken22222222222222222222222222222222222" }, // Has freeze authority
  });
  
  const result = await screenPool(client, pool, DEFAULT_SCREENING_CONFIG);
  
  assert.strictEqual(result.passed, false);
  assert.ok(result.reasons.some(r => r.includes("Freeze authority")));
});

test("screenPool fails on high holder concentration", async () => {
  const client = createMockClient();
  const pool = createTestPool({
    base_token: { ...createTestPool().base_token, address: "LowLiqToken22222222222222222222222222222222222" }, // 80% top holder
  });
  
  const result = await screenPool(client, pool, DEFAULT_SCREENING_CONFIG);
  
  assert.strictEqual(result.passed, false);
  assert.ok(result.reasons.some(r => r.includes("Top 10 holders")));
});

test("screenPool fails on pool too new", async () => {
  const client = createMockClient();
  const pool = createTestPool({
    created_at: new Date(Date.now() - 30 * 60 * 1000).toISOString(), // 30 minutes ago
    base_token: { ...createTestPool().base_token, address: "FixToken11111111111111111111111111111111111111" },
  });
  
  const result = await screenPool(client, pool, { ...DEFAULT_SCREENING_CONFIG, minPoolAgeHours: 1 });
  
  assert.strictEqual(result.passed, false);
  assert.ok(result.reasons.some(r => r.includes("Pool age")));
});

test("screenPool fails on pool too old", async () => {
  const client = createMockClient();
  const pool = createTestPool({
    created_at: new Date(Date.now() - 400 * 24 * 60 * 60 * 1000).toISOString(), // 400 days ago
    base_token: { ...createTestPool().base_token, address: "FixToken11111111111111111111111111111111111111" },
  });
  
  const result = await screenPool(client, pool, { ...DEFAULT_SCREENING_CONFIG, maxPoolAgeHours: 720 });
  
  assert.strictEqual(result.passed, false);
  assert.ok(result.reasons.some(r => r.includes("Pool age")));
});

test("getPassedPools filters correctly", () => {
  const results = [
    { pool: createTestPool(), passed: true, reasons: [], liquidity_usd: 50000, pool_age_hours: 24, mint_authority_renounced: true, freeze_authority_renounced: true, holder_concentration_pct: 30, top_10_holder_pct: 30 },
    { pool: createTestPool(), passed: false, reasons: ["fail"], liquidity_usd: 500, pool_age_hours: 24, mint_authority_renounced: true, freeze_authority_renounced: true, holder_concentration_pct: 30, top_10_holder_pct: 30 },
    { pool: createTestPool(), passed: true, reasons: [], liquidity_usd: 50000, pool_age_hours: 24, mint_authority_renounced: true, freeze_authority_renounced: true, holder_concentration_pct: 30, top_10_holder_pct: 30 },
  ];
  
  const passed = getPassedPools(results);
  assert.strictEqual(passed.length, 2);
  assert.ok(passed.every(r => r.passed));
});

test("screenPool handles missing token detail gracefully", async () => {
  const client = createMockClient();
  const pool = createTestPool({
    base_token: { ...createTestPool().base_token, address: "UnknownToken11111111111111111111111111111111111" },
  });
  
  const result = await screenPool(client, pool, DEFAULT_SCREENING_CONFIG);
  
  // Should not crash, should mark authority as not renounced and add reason
  assert.strictEqual(result.mint_authority_renounced, false);
  assert.strictEqual(result.freeze_authority_renounced, false);
  assert.ok(result.reasons.some(r => r.includes("tidak diketahui") || r.includes("failed")));
});

test("screenPool reports top_10_holder_pct null when all percentages are null (LIVE DATA)", async () => {
  // Live CoinGecko top_holders returns percentage: null for every holder
  // (verified 2 Des 2026, Buffett + JOHN tokens). Concentration is unknown,
  // never 0.0%, and the pool must not fail on it.
  const holders = Array.from({ length: 10 }, (_, i) => ({
    address: `Holder${i}11111111111111111111111111111111111111`,
    amount: "1000000",
    percentage: null,
    rank: i + 1,
  }));
  const client = {
    getTokenDetailUnified: async () => ({ mint_authority: null, freeze_authority: null }),
    getTopHoldersUnified: async () => ({ address: "TestToken11111111111111111111111111111111111111", holders }),
  };
  const pool = createTestPool({
    reserve_usd: 50000,
    base_token: { ...createTestPool().base_token, address: "FixToken11111111111111111111111111111111111111" },
  });

  const result = await screenPool(client, pool, DEFAULT_SCREENING_CONFIG);

  assert.strictEqual(result.top_10_holder_pct, null);
  assert.strictEqual(result.holder_concentration_pct, null);
  assert.strictEqual(result.passed, true);
  assert.ok(result.reasons.some(r => r.includes("tidak diketahui")));
});
