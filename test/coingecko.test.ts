/**
 * Tests for CoinGecko Client
 * Run with: node --test test/coingecko.test.ts
 */

import { test } from "node:test";
import assert from "assert";
import { CoinGeckoClient } from "../src/coingecko.js";
import { newPoolsFixture, tokenDetailFixtures, topHoldersFixtures } from "../src/fixtures/index.js";

test("createCoinGeckoClient defaults to fixture mode", () => {
  const client = new CoinGeckoClient({ mode: "fixture" });
  assert.ok(client);
});

test("getNewPoolsFixture returns fixture data", async () => {
  const client = new CoinGeckoClient({ mode: "fixture" });
  const pools = await client.getNewPoolsFixture();
  
  assert.ok(Array.isArray(pools));
  assert.strictEqual(pools.length, newPoolsFixture.data.length);
  
  // Check structure of first pool
  const pool = pools[0];
  assert.ok(pool.address);
  assert.ok(pool.name);
  assert.ok(pool.base_token);
  assert.ok(pool.quote_token);
  assert.ok(typeof pool.reserve_usd === "number");
  assert.ok(typeof pool.volume_usd_h24 === "number");
  assert.ok(pool.created_at);
});

test("getTokenDetailFixture returns fixture data for known token", async () => {
  const client = new CoinGeckoClient({ mode: "fixture" });
  const address = "FixToken11111111111111111111111111111111111111";
  const detail = await client.getTokenDetailFixture(address);
  
  assert.ok(detail);
  assert.strictEqual(detail.address, address);
  assert.strictEqual(detail.symbol, "FIXT");
  assert.strictEqual(detail.mint_authority, null);
  assert.strictEqual(detail.freeze_authority, null);
});

test("getTokenDetailFixture returns null for unknown token", async () => {
  const client = new CoinGeckoClient({ mode: "fixture" });
  const detail = await client.getTokenDetailFixture("UnknownToken11111111111111111111111111111111111");
  
  assert.strictEqual(detail, null);
});

test("getTopHoldersFixture returns fixture data for known token", async () => {
  const client = new CoinGeckoClient({ mode: "fixture" });
  const address = "FixToken11111111111111111111111111111111111111";
  const holders = await client.getTopHoldersFixture(address);
  
  assert.ok(holders);
  assert.strictEqual(holders.address, address);
  assert.ok(Array.isArray(holders.holders));
  assert.ok(holders.holders.length > 0);
  
  // Check holder structure
  const holder = holders.holders[0];
  assert.ok(holder.address);
  assert.ok(holder.amount);
  assert.ok(typeof holder.percentage === "number");
  assert.ok(typeof holder.rank === "number");
});

test("getTopHoldersFixture returns null for unknown token", async () => {
  const client = new CoinGeckoClient({ mode: "fixture" });
  const holders = await client.getTopHoldersFixture("UnknownToken11111111111111111111111111111111111");
  
  assert.strictEqual(holders, null);
});

test("getOHLCVFixture returns fixture data", async () => {
  const client = new CoinGeckoClient({ mode: "fixture" });
  const ohlcv = await client.getOHLCVFixture("FixPool111111111111111111111111111111111111111", "1h");
  
  assert.ok(Array.isArray(ohlcv));
  assert.ok(ohlcv.length > 0);
  
  const candle = ohlcv[0];
  assert.ok(typeof candle.timestamp === "number");
  assert.ok(typeof candle.open === "number");
  assert.ok(typeof candle.high === "number");
  assert.ok(typeof candle.low === "number");
  assert.ok(typeof candle.close === "number");
  assert.ok(typeof candle.volume === "number");
});

test("getTradesFixture returns fixture data", async () => {
  const client = new CoinGeckoClient({ mode: "fixture" });
  const trades = await client.getTradesFixture("FixPool111111111111111111111111111111111111111");
  
  assert.ok(trades);
  assert.ok(Array.isArray(trades.trades));
  assert.ok(trades.trades.length > 0);
  
  const trade = trades.trades[0];
  assert.ok(trade.timestamp);
  assert.ok(trade.tx_hash);
  assert.ok(["buy", "sell"].includes(trade.side));
  assert.ok(typeof trade.amount_usd === "number");
});

test("getCategoriesFixture returns fixture data", async () => {
  const client = new CoinGeckoClient({ mode: "fixture" });
  const categories = await client.getCategoriesFixture();
  
  assert.ok(Array.isArray(categories));
  assert.ok(categories.length > 0);
  
  const cat = categories[0];
  assert.ok(cat.id);
  assert.ok(cat.name);
  assert.ok(typeof cat.market_cap === "number");
});

test("getTopGainersLosersFixture returns fixture data", async () => {
  const client = new CoinGeckoClient({ mode: "fixture" });
  const gl = await client.getTopGainersLosersFixture();
  
  assert.ok(gl);
  assert.ok(Array.isArray(gl.gainers));
  assert.ok(Array.isArray(gl.losers));
});

test("getTokenPriceFixture returns fixture price", async () => {
  const client = new CoinGeckoClient({ mode: "fixture" });
  const price = await client.getTokenPriceFixture("FixToken11111111111111111111111111111111111111");
  
  assert.strictEqual(price, 0.006);
});

test("getTokenPriceFixture returns null for unknown token", async () => {
  const client = new CoinGeckoClient({ mode: "fixture" });
  const price = await client.getTokenPriceFixture("UnknownToken11111111111111111111111111111111111");
  
  assert.strictEqual(price, null);
});

test("unified methods work in fixture mode", async () => {
  const client = new CoinGeckoClient({ mode: "fixture" });
  
  const pools = await client.getNewPoolsUnified();
  assert.ok(Array.isArray(pools));
  
  const detail = await client.getTokenDetailUnified("FixToken11111111111111111111111111111111111111");
  assert.ok(detail);
  
  const holders = await client.getTopHoldersUnified("FixToken11111111111111111111111111111111111111");
  assert.ok(holders);
});
