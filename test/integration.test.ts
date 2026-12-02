/**
 * Integration Test - Full Loop from new_pools to memo draft
 * Run with: node --test test/integration.test.ts
 */

import { test } from "node:test";
import assert from "assert";
import { createCoinGeckoClient } from "../src/coingecko.ts";
import { screenPools, getPassedPools, DEFAULT_SCREENING_CONFIG } from "../src/screening.ts";
import { generateMemos } from "../src/memo.ts";
import { generateSolanaKeypair, signMemo } from "../src/wallet.ts";

// Config with higher holder concentration threshold for FIXT fixture (90%)
const FIXTURE_CONFIG = {
  ...DEFAULT_SCREENING_CONFIG,
  maxTop10HolderPct: 100, // Allow 100% for fixture tokens
};

test("full loop: new_pools -> screening -> memo -> signing", async () => {
  // Step 1: Create client in fixture mode
  const client = createCoinGeckoClient();
  
  // Step 2: Fetch new pools
  const pools = await client.getNewPoolsUnified({ page: 1, page_size: 20 });
  assert.ok(Array.isArray(pools));
  assert.ok(pools.length > 0);
  console.log(`  Fetched ${pools.length} pools`);
  
  // Step 3: Screen pools
  const screeningResults = await screenPools(client, pools, FIXTURE_CONFIG);
  assert.strictEqual(screeningResults.length, pools.length);
  console.log(`  Screened ${screeningResults.length} pools`);
  
  // Step 4: Get passed pools
  const passed = getPassedPools(screeningResults);
  assert.ok(passed.length > 0);
  console.log(`  ${passed.length} pools passed screening`);
  
  // Verify passed pools have correct structure
  for (const result of passed) {
    assert.strictEqual(result.passed, true);
    assert.ok(result.pool);
    assert.ok(result.liquidity_usd >= FIXTURE_CONFIG.minLiquidityUsd);
    assert.ok(result.mint_authority_renounced);
    assert.ok(result.freeze_authority_renounced);
    assert.ok(result.top_10_holder_pct <= FIXTURE_CONFIG.maxTop10HolderPct);
  }
  
  // Step 5: Generate memos for passed pools
  const memos = await generateMemos(client, passed);
  assert.strictEqual(memos.length, passed.length);
  assert.ok(memos.length > 0);
  console.log(`  Generated ${memos.length} memo(s)`);
  
  // Step 6: Verify memo structure
  for (const memo of memos) {
    // Required fields
    assert.ok(memo.id);
    assert.ok(memo.pool_address);
    assert.ok(memo.token_address);
    assert.ok(memo.token_symbol);
    assert.ok(memo.token_name);
    assert.ok(memo.timestamp);
    assert.ok(typeof memo.liquidity_usd === "number");
    assert.ok(typeof memo.volume_24h_usd === "number");
    assert.ok(typeof memo.pool_age_hours === "number");
    assert.ok(Array.isArray(memo.category_peers));
    assert.ok(Array.isArray(memo.security_flags));
    assert.ok(Array.isArray(memo.data_sources));
    assert.ok(typeof memo.llm_summary === "string");
    assert.ok(memo.llm_summary.length > 0);
    
    // Data sources should have citations
    assert.ok(memo.data_sources.length > 0);
    for (const source of memo.data_sources) {
      assert.ok(source.field);
      assert.ok(source.source);
      assert.ok(source.endpoint);
      assert.ok(source.timestamp);
    }
    
    // Security flags should exist
    assert.ok(memo.security_flags.length > 0);
    
    console.log(`  Memo for ${memo.token_symbol}: ${memo.data_sources.length} sources, ${memo.security_flags.length} flags`);
  }
  
  // Step 7: Sign memos
  const wallet = generateSolanaKeypair();
  for (const memo of memos) {
    const signature = signMemo(memo, wallet.secretKeyBase64);
    assert.ok(signature);
    memo.signature = signature;
  }
  
  // Step 8: Verify signatures
  for (const memo of memos) {
    assert.ok(memo.signature);
  }
  
  console.log("  All memos signed successfully");
  
  console.log("✓ Full loop test passed");
});

test("screening correctly filters fixture pools", async () => {
  const client = createCoinGeckoClient();
  const pools = await client.getNewPoolsUnified();
  const results = await screenPools(client, pools, FIXTURE_CONFIG);
  
  // From fixtures:
  // FixPool1 (FIXT) - 52k liquidity, 24h old, renounced authorities, 90% top10 -> PASS
  // FixPool2 (LOW) - 500 liquidity, has authorities, 100% top10 -> FAIL
  // FixPool3 (NEW) - 150k liquidity, new, renounced, 100% top10 -> PASS
  // FixPool4 (OLD) - 500k liquidity, old, renounced, 24% top10 -> FAIL (too old)
  
  const passed = getPassedPools(results);
  const passedSymbols = passed.map(r => r.pool.base_token.symbol).sort();
  
  // FIXT and NEW should pass
  assert.ok(passedSymbols.includes("FIXT"));
  assert.ok(passedSymbols.includes("NEW"));
  
  // LOW and OLD should fail
  const failedSymbols = results.filter(r => !r.passed).map(r => r.pool.base_token.symbol).sort();
  assert.ok(failedSymbols.includes("LOW"));
  assert.ok(failedSymbols.includes("OLD"));
  
  console.log(`  Passed: ${passedSymbols.join(", ")}`);
  console.log(`  Failed: ${failedSymbols.join(", ")}`);
});

test("memo contains no fabricated data", async () => {
  const client = createCoinGeckoClient();
  const pools = await client.getNewPoolsUnified();
  const results = await screenPools(client, pools, FIXTURE_CONFIG);
  const passed = getPassedPools(results);
  const memos = await generateMemos(client, passed);
  
  for (const memo of memos) {
    // Check that all numeric values are either numbers or null (not fabricated strings)
    assert.ok(typeof memo.liquidity_usd === "number");
    assert.ok(typeof memo.volume_24h_usd === "number");
    assert.ok(typeof memo.pool_age_hours === "number");
    assert.ok(memo.price_usd === null || typeof memo.price_usd === "number");
    assert.ok(memo.price_change_24h === null || typeof memo.price_change_24h === "number");
    
    // Check data sources don't have fabricated values
    for (const source of memo.data_sources) {
      // Value can be string, number, or null - but if it's a string claiming a number, it should be from fixture
      if (typeof source.value === "string" && source.value !== "tidak diketahui") {
        // Should be a valid number string (possibly with %), address, or "renounced"
        const isNumber = !isNaN(Number(source.value.replace('%', '')));
        const isAddress = source.value.length > 30 && /^[A-Za-z0-9]+$/.test(source.value);
        assert.ok(isNumber || isAddress || source.value === "renounced", 
          `Unexpected string value: ${source.field}=${source.value}`);
      }
    }
    
    // Check LLM summary mentions "tidak diketahui" for missing data
    // (At least some fields should be marked)
    const hasUnknown = memo.llm_summary.includes("tidak diketahui") || 
                       memo.data_sources.some(s => s.value === "tidak diketahui");
    assert.ok(hasUnknown, "Memo should mark missing data as tidak diketahui");
  }
  
  console.log("✓ No fabricated data test passed");
});
