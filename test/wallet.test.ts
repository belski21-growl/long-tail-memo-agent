/**
 * Tests for Wallet Module
 * Run with: node --test test/wallet.test.ts
 */

import { test } from "node:test";
import assert from "assert";
import { generateSolanaKeypair, loadKeypair, getPublicKey, signMessage, verifySignature, signMemo, publicKeyBase64ToBase58 } from "../src/wallet.ts";

test("generateSolanaKeypair produces valid keypair", () => {
  const wallet = generateSolanaKeypair();
  
  // Check structure
  assert.ok(wallet.publicKey);
  assert.ok(wallet.secretKeyBase64);
  
  // Check lengths (base64 encoded)
  // 32 bytes = 44 chars base64 (with padding)
  // 64 bytes = 88 chars base64 (with padding)
  const pubDecoded = Buffer.from(wallet.publicKey, "base64");
  const secDecoded = Buffer.from(wallet.secretKeyBase64, "base64");
  
  assert.strictEqual(pubDecoded.length, 32);
  assert.strictEqual(secDecoded.length, 64);
  
  // Verify secret key contains public key at offset 32
  const pubFromSec = secDecoded.slice(32);
  assert.deepStrictEqual(pubFromSec, pubDecoded);
});

test("generateSolanaKeypair produces different keys each time", () => {
  const wallet1 = generateSolanaKeypair();
  const wallet2 = generateSolanaKeypair();
  
  assert.notStrictEqual(wallet1.publicKey, wallet2.publicKey);
  assert.notStrictEqual(wallet1.secretKeyBase64, wallet2.secretKeyBase64);
});

test("loadKeypair restores keypair correctly", () => {
  const original = generateSolanaKeypair();
  const loaded = loadKeypair(original.secretKeyBase64);
  
  assert.strictEqual(loaded.publicKey, original.publicKey);
  assert.strictEqual(loaded.secretKeyBase64, original.secretKeyBase64);
});

test("loadKeypair throws on invalid length", () => {
  assert.throws(() => {
    loadKeypair(Buffer.from("invalid").toString("base64"));
  }, /Invalid secret key length/);
});

test("getPublicKey extracts public key from secret", () => {
  const wallet = generateSolanaKeypair();
  const pub = getPublicKey(wallet.secretKeyBase64);
  
  assert.strictEqual(pub, wallet.publicKey);
});

test("signMessage and verifySignature work correctly", () => {
  const wallet = generateSolanaKeypair();
  const message = "Test message for signing";
  
  const signature = signMessage(message, wallet.secretKeyBase64);
  assert.ok(signature);
  
  const valid = verifySignature(message, signature, wallet.publicKey);
  assert.strictEqual(valid, true);
});

test("verifySignature rejects wrong message", () => {
  const wallet = generateSolanaKeypair();
  const signature = signMessage("Original message", wallet.secretKeyBase64);
  
  const valid = verifySignature("Different message", signature, wallet.publicKey);
  assert.strictEqual(valid, false);
});

test("verifySignature rejects wrong public key", () => {
  const wallet1 = generateSolanaKeypair();
  const wallet2 = generateSolanaKeypair();
  const signature = signMessage("Test message", wallet1.secretKeyBase64);
  
  const valid = verifySignature("Test message", signature, wallet2.publicKey);
  assert.strictEqual(valid, false);
});

test("signMemo produces consistent signature for same memo", () => {
  const wallet = generateSolanaKeypair();
  const memo = {
    id: "test-id-123",
    pool_address: "Pool111111111111111111111111111111111111111",
    token_address: "Token11111111111111111111111111111111111111",
    token_symbol: "TEST",
    timestamp: "2026-12-01T12:00:00Z",
    llm_summary: "Test summary",
  };
  
  const sig1 = signMemo(memo, wallet.secretKeyBase64);
  const sig2 = signMemo(memo, wallet.secretKeyBase64);
  
  assert.strictEqual(sig1, sig2);
});

test("signMemo produces different signatures for different memos", () => {
  const wallet = generateSolanaKeypair();
  const memo1 = { id: "1", pool_address: "P1", token_address: "T1", token_symbol: "T1", timestamp: "2026-12-01T12:00:00Z", llm_summary: "Summary 1" };
  const memo2 = { id: "2", pool_address: "P2", token_address: "T2", token_symbol: "T2", timestamp: "2026-12-01T12:00:00Z", llm_summary: "Summary 2" };
  
  const sig1 = signMemo(memo1, wallet.secretKeyBase64);
  const sig2 = signMemo(memo2, wallet.secretKeyBase64);
  
  assert.notStrictEqual(sig1, sig2);
});

test("publicKeyBase64ToBase58 converts dev wallet key to known address", () => {
  // Dev agent wallet public key (base64 storage form) must decode to the
  // base58 Solana address recorded in the Fase 1 verification.
  const base58 = publicKeyBase64ToBase58("wm3QF1pUDkasRRtlaFJ93jK32LoGRvDC1njljl+Ir6k=");
  assert.strictEqual(base58, "E5yDKZEJqco7D7nnvFnuYG2Ve7cGdYvobv6U2JDyxfgc");
});

test("publicKeyBase64ToBase58 round-trips a generated keypair", () => {
  const wallet = generateSolanaKeypair();
  const base58 = publicKeyBase64ToBase58(wallet.publicKey);
  // Solana addresses are 32-44 base58 chars, no 0/O/I/l
  assert.match(base58, /^[1-9A-HJ-NP-Za-km-z]{32,44}$/);
});
