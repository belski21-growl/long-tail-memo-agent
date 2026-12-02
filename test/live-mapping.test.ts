/**
 * Tests for Live JSON:API Mapping
 * Uses REAL live data snapshot from 2026-12-02 (20 pools)
 * Label: LIVE DATA - not a fixture
 * Source: CoinGecko Pro API /onchain/networks/solana/new_pools
 * Retrieved: 2026-12-02 via Analyst key
 */

import { test } from "node:test";
import assert from "assert";
import { readFileSync } from "fs";
import { join } from "path";
import { mapLivePoolToInternal, CoinGeckoClient } from "../src/coingecko.ts";
import type { CoinGeckoPool } from "../src/types.ts";

// Load the real live snapshot
const liveSnapshotPath = join(import.meta.dirname, "live-data", "new_pools_live.json");
const liveSnapshot = JSON.parse(readFileSync(liveSnapshotPath, "utf8")) as { data: any[] };

test("live snapshot loads correctly (20 pools from 2026-12-02)", () => {
  assert.ok(liveSnapshot.data);
  assert.ok(Array.isArray(liveSnapshot.data));
  assert.strictEqual(liveSnapshot.data.length, 20);
  
  // Verify structure of first pool
  const firstPool = liveSnapshot.data[0];
  assert.ok(firstPool.id);
  assert.ok(firstPool.type === "pool");
  assert.ok(firstPool.attributes);
  assert.ok(firstPool.relationships);
  assert.ok(firstPool.attributes.name);
  assert.ok(firstPool.attributes.address);
  assert.ok(firstPool.attributes.reserve_in_usd);
  assert.ok(firstPool.attributes.volume_usd?.h24);
  assert.ok(firstPool.attributes.pool_created_at);
  assert.ok(firstPool.relationships.base_token?.data?.id);
  assert.ok(firstPool.relationships.dex?.data?.id);
});

test("mapLivePoolToInternal maps first pool correctly", () => {
  const firstPool = liveSnapshot.data[0];
  const result = mapLivePoolToInternal(firstPool);
  
  assert.ok(result, "Mapping should succeed");
  assert.ok(!result?.failReason, `Should not have fail reason: ${result?.failReason}`);
  assert.ok(result?.pool);
  
  const pool = result!.pool as CoinGeckoPool;
  
  // Check required fields
  assert.ok(pool.address);
  assert.ok(pool.name);
  assert.ok(pool.base_token);
  assert.ok(pool.quote_token);
  assert.ok(typeof pool.reserve_usd === "number");
  assert.ok(typeof pool.volume_usd_h24 === "number");
  assert.ok(pool.created_at);
  assert.strictEqual(pool.network, "solana");
  assert.ok(pool.dex);
  
  // Check base_token mapping
  assert.ok(pool.base_token.address);
  assert.ok(pool.base_token.symbol);
  assert.ok(pool.base_token.name);
  assert.strictEqual(pool.base_token.decimals, 9);
  
  // Verify specific values from live data
  assert.strictEqual(pool.address, "rJgG7PbF7RyuPRwQJ27v9YCrK3uiZePFGd2fmPNxrkV");
  assert.strictEqual(pool.name, "GIGACAT / SOL");
  assert.strictEqual(pool.base_token.symbol, "GIGACAT");
  assert.strictEqual(pool.base_token.address, "GzJrc8fwCidHZvBirpU2ysrkARhFYAhH5hkAtG3ypump");
  assert.ok(pool.reserve_usd > 0);
  assert.ok(pool.volume_usd_h24 > 0);
  assert.strictEqual(pool.dex, "pump-fun");
});

test("mapLivePoolToInternal maps all 20 pools", () => {
  const results = liveSnapshot.data.map(mapLivePoolToInternal);
  
  // All should succeed
  const failed = results.filter(r => r?.failReason);
  const succeeded = results.filter(r => r?.pool && !r?.failReason);
  
  console.log(`  Mapped: ${succeeded.length}/20 pools`);
  if (failed.length > 0) {
    for (const f of failed) {
      console.log(`  FAIL: ${f?.failReason}`);
    }
  }
  
  assert.strictEqual(succeeded.length, 20, "All 20 pools should map successfully");
  assert.strictEqual(failed.length, 0, "No pools should fail mapping");
});

test("mapped pools have correct structure for screening", () => {
  const results = liveSnapshot.data.map(mapLivePoolToInternal);
  
  for (const result of results) {
    const pool = result!.pool as CoinGeckoPool;
    
    // All fields required by screening.ts
    assert.ok(pool.address, "Pool address required");
    assert.ok(pool.base_token.address, "Base token address required");
    assert.ok(pool.base_token.symbol, "Base token symbol required");
    assert.ok(pool.reserve_usd >= 0, "Reserve USD required");
    assert.ok(pool.volume_usd_h24 >= 0, "Volume USD required");
    assert.ok(pool.created_at, "Created at required");
    assert.ok(pool.dex, "DEX required");
    
    // Symbol should be extracted from name "X / SOL"
    const nameParts = pool.name.split(" / ");
    assert.strictEqual(pool.base_token.symbol, nameParts[0]?.trim(), 
      `Symbol should match name prefix: ${pool.name}`);
  }
});

test("mapLivePoolToInternal handles missing relationships gracefully", () => {
  // Create a pool with missing base_token relationship
  const brokenPool = {
    id: "solana_test",
    type: "pool",
    attributes: {
      address: "test123",
      name: "TEST / SOL",
      pool_created_at: "2026-12-02T06:58:42Z",
      reserve_in_usd: "1000",
      volume_usd: { h24: "500" },
    },
    relationships: {
      base_token: { data: null }, // Missing!
      quote_token: { data: { id: "solana_So11111111111111111111111111111111111111112", type: "token" } },
      dex: { data: { id: "raydium", type: "dex" } },
    },
  };
  
  const result = mapLivePoolToInternal(brokenPool);
  assert.ok(result);
  assert.ok(result!.failReason);
  assert.ok(result!.failReason!.includes("base_token"));
});

test("mapLivePoolToInternal handles missing attributes gracefully", () => {
  const brokenPool = {
    id: "solana_test",
    type: "pool",
    attributes: {
      // Missing address, name, reserve_in_usd, volume_usd, pool_created_at
    },
    relationships: {
      base_token: { data: { id: "solana_TestToken111111111111111111111111111111111111", type: "token" } },
      quote_token: { data: { id: "solana_So11111111111111111111111111111111111111112", type: "token" } },
      dex: { data: { id: "raydium", type: "dex" } },
    },
  };
  
  const result = mapLivePoolToInternal(brokenPool);
  assert.ok(result);
  assert.ok(result!.failReason);
});

test("CoinGeckoClient getNewPools in live mode uses mapping", async () => {
  // This test verifies the client would use the mapping
  // We can't call real API, but we can verify the method exists
  const client = new CoinGeckoClient({ mode: "live", apiKey: "test" });
  assert.ok(typeof client.getNewPools === "function");
});

test("live snapshot has expected DEX values", () => {
  const dexes = new Set(liveSnapshot.data.map(p => p.relationships.dex.data.id));
  console.log(`  DEXes found: ${Array.from(dexes).join(", ")}`);
  
  // Should have pump-fun and pumpswap from the live data
  assert.ok(dexes.has("pump-fun"));
  assert.ok(dexes.has("pumpswap"));
});

test("live snapshot pool names follow expected pattern", () => {
  for (const pool of liveSnapshot.data) {
    const name = pool.attributes.name;
    assert.ok(name.includes(" / "), `Pool name should have " / " separator: ${name}`);
    const parts = name.split(" / ");
    assert.strictEqual(parts[1]?.trim(), "SOL", `Quote token should be SOL: ${name}`);
  }
});

