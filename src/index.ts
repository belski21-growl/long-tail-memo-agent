/**
 * Memo Desk - Main Entry Point
 * Autonomous Solana token due-diligence agent using CoinGecko data
 * Fase 1: Runs with fixtures, stub LLM, local execution
 */

import { createCoinGeckoClient } from "./coingecko.ts";
import { screenPools, getPassedPools, DEFAULT_SCREENING_CONFIG, loadScreeningConfigFromEnv } from "./screening.ts";
import { generateMemos } from "./memo.ts";
import { generateSolanaKeypair, signMemo, loadKeypair } from "./wallet.ts";
import { validateEnvOrExit } from "./validation.ts";
import type { MemoDraft, ScreeningResult } from "./types.ts";
import { writeFileSync, readFileSync, existsSync } from "fs";
import { join } from "path";

const WALLET_ENV_PATH = join(process.cwd(), ".env");

interface AgentConfig {
  screening: typeof DEFAULT_SCREENING_CONFIG;
  walletSecretKey?: string;
  outputDir: string;
}

const DEFAULT_CONFIG: AgentConfig = {
  screening: DEFAULT_SCREENING_CONFIG,
  outputDir: join(process.cwd(), "output"),
};

function getModeLabel(): string {
  const mode = process.env.COINGECKO_MODE || "fixture";
  const llmConfigured = !!(process.env.LLM_BASE_URL && process.env.LLM_API_KEY);
  
  if (mode === "live") {
    return llmConfigured ? "Live (CoinGecko API + real LLM)" : "Live (CoinGecko API + stub LLM)";
  }
  return "Fase 1 (fixtures + stub LLM)";
}

async function ensureWallet(): Promise<string> {
  // Check if wallet exists in .env
  if (existsSync(WALLET_ENV_PATH)) {
    const envContent = readFileSync(WALLET_ENV_PATH, "utf8");
    const match = envContent.match(/AGENT_WALLET_SECRET=([^\n]+)/);
    if (match) {
      console.log("Loaded existing agent wallet from .env");
      return match[1];
    }
  }

  // Generate new wallet
  console.log("Generating new agent wallet...");
  const wallet = generateSolanaKeypair();
  
  // Append to .env
  const envEntry = `\nAGENT_WALLET_SECRET=${wallet.secretKeyBase64}\nAGENT_WALLET_PUBLIC=${wallet.publicKey}\n`;
  writeFileSync(WALLET_ENV_PATH, envEntry, { flag: "a" });
  
  console.log(`Generated new agent wallet:`);
  console.log(`  Public Key: ${wallet.publicKey}`);
  console.log(`  Secret Key: (stored in .env - DO NOT COMMIT)`);
  
  return wallet.secretKeyBase64;
}

export async function runAgent(config: AgentConfig = DEFAULT_CONFIG): Promise<MemoDraft[]> {
  // Validate environment - use fixture mode validation for backwards compat
  // (live mode validation is stricter and done by scheduler)
  const validationMode = (process.env.COINGECKO_MODE === "live") ? "live" : "fixture";
  validateEnvOrExit(validationMode);

  console.log("=== Memo Desk Agent Starting ===");
  console.log(`Mode: ${getModeLabel()}`);
  console.log("");

  // Initialize CoinGecko client
  const client = createCoinGeckoClient();
  console.log(`CoinGecko mode: ${process.env.COINGECKO_MODE || "fixture"}`);
  console.log("");

  // Load screening config from env (with defaults)
  const screeningConfig = loadScreeningConfigFromEnv();
  // Fixture mode: fixture tokens have high holder concentration (FIXT 90%, NEW 100%).
  // Fase 1 entry point used maxTop10HolderPct 100 for fixtures; live mode keeps
  // the strict default unless the user sets MAX_TOP10_HOLDER_PCT explicitly.
  if ((process.env.COINGECKO_MODE || "fixture") !== "live" && !process.env.MAX_TOP10_HOLDER_PCT) {
    screeningConfig.maxTop10HolderPct = 100;
  }
  console.log("Screening config:", JSON.stringify(screeningConfig, null, 2));
  console.log("");

  // Ensure wallet exists
  const walletSecret = await ensureWallet();
  console.log("");

  // Step 1: Fetch new pools
  console.log("Step 1: Fetching new pools...");
  const pools = await client.getNewPoolsUnified({ page: 1, page_size: 20 });
  console.log(`Found ${pools.length} new pools`);
  console.log("");

  // Step 2: Screen pools
  console.log("Step 2: Screening pools...");
  const screeningResults = await screenPools(client, pools, screeningConfig);
  const passed = getPassedPools(screeningResults);
  console.log(`Screened ${screeningResults.length} pools, ${passed.length} passed`);
  
  for (const result of screeningResults) {
    const status = result.passed ? "PASS" : "FAIL";
    console.log(`  [${status}] ${result.pool.base_token.symbol} (${result.pool.address.slice(0,8)}...) - ${result.reasons.join("; ") || "OK"}`);
  }
  console.log("");

  // Step 3: Generate memos for passed pools
  console.log("Step 3: Generating memos...");
  const memos = await generateMemos(client, passed);
  console.log(`Generated ${memos.length} memo(s)`);
  console.log("");

  // Step 4: Sign memos
  console.log("Step 4: Signing memos...");
  for (const memo of memos) {
    const signature = signMemo(memo, walletSecret);
    memo.signature = signature;
    console.log(`  Signed memo ${memo.id.slice(0,8)}... for ${memo.token_symbol}`);
  }
  console.log("");

  // Step 5: Save output
  console.log("Step 5: Saving output...");
  const outputDir = config.outputDir;
  const fs = await import("fs");
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  for (const memo of memos) {
    const filename = `memo_${memo.token_symbol}_${memo.id.slice(0,8)}.json`;
    const filepath = join(outputDir, filename);
    writeFileSync(filepath, JSON.stringify(memo, null, 2));
    console.log(`  Saved: ${filename}`);
  }

  // Also save a summary
  const summary = {
    run_timestamp: new Date().toISOString(),
    total_pools: pools.length,
    passed_screening: passed.length,
    memos_generated: memos.length,
    memos: memos.map(m => ({
      id: m.id,
      token: m.token_symbol,
      pool: m.pool_address.slice(0,8) + "...",
      signed: !!m.signature,
    })),
  };
  writeFileSync(join(outputDir, "run_summary.json"), JSON.stringify(summary, null, 2));
  console.log(`  Saved: run_summary.json`);
  console.log("");

  console.log("=== Memo Desk Agent Complete ===");
  return memos;
}

// CLI entry point
async function main() {
  try {
    const memos = await runAgent();
    process.exit(0);
  } catch (error) {
    console.error("Agent error:", error);
    process.exit(1);
  }
}

// CLI entry point (only when run directly, not when imported by scheduler)
if (import.meta.url === "file://" + process.argv[1]) {
  main();
}
