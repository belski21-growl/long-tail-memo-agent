/**
 * Scheduler / Polling Loop
 * Runs the agent continuously with configurable interval
 * Default: fixture mode; live mode waits for API key
 */

import { runAgent } from "./index.ts";
import { validateEnvOrExit } from "./validation.ts";

export interface SchedulerConfig {
  intervalMs: number;
  runOnce: boolean;
  mode: "fixture" | "live";
}

export function loadSchedulerConfigFromEnv(): SchedulerConfig {
  const intervalMs = process.env.POLL_INTERVAL_MS 
    ? Number(process.env.POLL_INTERVAL_MS) 
    : 300000; // default 5 minutes
  
  const runOnce = process.env.RUN_ONCE === "true";
  
  const mode = (process.env.COINGECKO_MODE as "fixture" | "live") || "fixture";
  
  return { intervalMs, runOnce, mode };
}

export async function startScheduler(config?: Partial<SchedulerConfig>): Promise<void> {
  const envConfig = loadSchedulerConfigFromEnv();
  const finalConfig = { ...envConfig, ...config };
  
  // Validate environment for scheduler mode
  validateEnvOrExit("scheduler");
  
  console.log("=== Memo Desk Scheduler Starting ===");
  console.log(`Mode: ${finalConfig.mode}`);
  console.log(`Interval: ${finalConfig.intervalMs}ms (${(finalConfig.intervalMs / 1000 / 60).toFixed(1)} minutes)`);
  console.log(`Run once: ${finalConfig.runOnce}`);
  console.log("");
  
  let runCount = 0;
  const maxRuns = finalConfig.runOnce ? 1 : Infinity;
  
  async function runLoop() {
    while (runCount < maxRuns) {
      runCount++;
      console.log(`\n=== Run #${runCount} ===`);
      const startTime = Date.now();
      
      try {
        // Set mode for this run
        process.env.COINGECKO_MODE = finalConfig.mode;
        
        await runAgent();
        
        const duration = Date.now() - startTime;
        console.log(`Run #${runCount} completed in ${duration}ms`);
      } catch (error) {
        console.error(`Run #${runCount} failed:`, error);
      }
      
      if (runCount >= maxRuns) break;
      
      // Wait for next interval
      console.log(`Waiting ${finalConfig.intervalMs}ms until next run...`);
      await new Promise(resolve => setTimeout(resolve, finalConfig.intervalMs));
    }
    
    console.log("\n=== Scheduler Stopped ===");
  }
  
  // Handle graceful shutdown
  const shutdown = async () => {
    console.log("\nReceived shutdown signal, stopping scheduler...");
    process.exit(0);
  };
  
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
  
  await runLoop();
}

// CLI entry point
if (import.meta.url === "file://" + process.argv[1]) {
  startScheduler().catch(err => {
    console.error("Scheduler error:", err);
    process.exit(1);
  });
}
