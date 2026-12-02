/**
 * Environment Validation + Error Handling
 * Validates required env vars, provides clear error messages
 * Includes rate limiting and retry helpers for live API calls
 */

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export interface RequiredEnvVar {
  name: string;
  description: string;
  requiredFor: string[];
}

/**
 * Required environment variables and their purposes
 */
export const REQUIRED_ENV_VARS: RequiredEnvVar[] = [
  {
    name: "COINGECKO_API_KEY",
    description: "CoinGecko Pro API key (get from https://docs.coingecko.com/ or Analyst key via Tally)",
    requiredFor: ["live CoinGecko mode"],
  },
  {
    name: "COINGECKO_MODE",
    description: "Set to 'live' for live API, 'fixture' for development (default: fixture)",
    requiredFor: ["live CoinGecko mode"],
  },
  {
    name: "LLM_BASE_URL",
    description: "OpenAI-compatible LLM endpoint (e.g., https://api.deepseek.com/v1, http://localhost:11434/v1)",
    requiredFor: ["real LLM integration"],
  },
  {
    name: "LLM_API_KEY",
    description: "API key for LLM endpoint",
    requiredFor: ["real LLM integration"],
  },
  {
    name: "LLM_MODEL",
    description: "LLM model name (default: deepseek-chat)",
    requiredFor: ["real LLM integration"],
  },
  {
    name: "PUBLISH_CHANNEL",
    description: "Publishing channel: 'x', 'telegram', or 'none' (default: none)",
    requiredFor: ["publishing to X/Telegram"],
  },
  {
    name: "X_API_KEY",
    description: "X API Key for posting",
    requiredFor: ["X publishing"],
  },
  {
    name: "X_API_SECRET",
    description: "X API Secret for posting",
    requiredFor: ["X publishing"],
  },
  {
    name: "X_ACCESS_TOKEN",
    description: "X Access Token for posting",
    requiredFor: ["X publishing"],
  },
  {
    name: "X_ACCESS_TOKEN_SECRET",
    description: "X Access Token Secret for posting",
    requiredFor: ["X publishing"],
  },
  {
    name: "TELEGRAM_BOT_TOKEN",
    description: "Telegram Bot Token for posting",
    requiredFor: ["Telegram publishing"],
  },
  {
    name: "TELEGRAM_CHAT_ID",
    description: "Telegram Chat ID to post to",
    requiredFor: ["Telegram publishing"],
  },
  {
    name: "AGENT_WALLET_SECRET",
    description: "Base64-encoded 64-byte Solana secret key (auto-generated if not set)",
    requiredFor: ["agent wallet signing"],
  },
  {
    name: "POLL_INTERVAL_MS",
    description: "Polling interval in milliseconds (default: 300000 = 5 minutes)",
    requiredFor: ["scheduler mode"],
  },
  {
    name: "RUN_ONCE",
    description: "Set to 'true' to run agent once and exit (default: false)",
    requiredFor: ["scheduler mode"],
  },
];

import { existsSync, readFileSync } from "fs";
import { join } from "path";

/**
 * Loads KEY=VALUE pairs from the local .env file into process.env
 * (only for keys not already set). No dependencies, same idea as dotenv.
 * Without this, validation runs before any .env value is visible and
 * wrongly warns that AGENT_WALLET_SECRET is missing when .env has it.
 */
export function loadEnvFile(): void {
  try {
    const envPath = join(process.cwd(), ".env");
    if (!existsSync(envPath)) return;
    const content = readFileSync(envPath, "utf8");
    for (const line of content.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      const value = trimmed.slice(eq + 1).trim();
      if (key && !(key in process.env)) {
        process.env[key] = value;
      }
    }
  } catch {
    // .env is optional; ignore read errors and let validation report
  }
}

/**
 * Validates environment for a specific mode
 */
export function validateEnvForMode(mode: "fixture" | "live" | "scheduler" | "publish"): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  
  // Always check wallet
  if (!process.env.AGENT_WALLET_SECRET) {
    warnings.push("AGENT_WALLET_SECRET not set - will auto-generate on first run");
  }
  
  switch (mode) {
    case "live":
      if (!process.env.COINGECKO_API_KEY || process.env.COINGECKO_API_KEY.trim() === "") {
        errors.push("COINGECKO_API_KEY is required for live mode");
      }
      // LLM is optional for live mode - will use stub if not configured
      if (!process.env.LLM_BASE_URL || process.env.LLM_BASE_URL.trim() === "") {
        warnings.push("LLM_BASE_URL not set - will use stub LLM in live mode");
      }
      if (!process.env.LLM_API_KEY || process.env.LLM_API_KEY.trim() === "") {
        warnings.push("LLM_API_KEY not set - will use stub LLM in live mode");
      }
      break;
      
    case "scheduler":
      if (process.env.COINGECKO_MODE === "live") {
        if (!process.env.COINGECKO_API_KEY || process.env.COINGECKO_API_KEY.trim() === "") {
          errors.push("COINGECKO_API_KEY is required for scheduler with live mode");
        }
        if (!process.env.LLM_BASE_URL || process.env.LLM_BASE_URL.trim() === "") {
          warnings.push("LLM_BASE_URL not set - will use stub LLM in scheduler");
        }
        if (!process.env.LLM_API_KEY || process.env.LLM_API_KEY.trim() === "") {
          warnings.push("LLM_API_KEY not set - will use stub LLM in scheduler");
        }
      }
      break;
      
    case "publish":
      const channel = process.env.PUBLISH_CHANNEL || "none";
      if (channel === "x") {
        if (!process.env.X_API_KEY) errors.push("X_API_KEY required for X publishing");
        if (!process.env.X_API_SECRET) errors.push("X_API_SECRET required for X publishing");
        if (!process.env.X_ACCESS_TOKEN) errors.push("X_ACCESS_TOKEN required for X publishing");
        if (!process.env.X_ACCESS_TOKEN_SECRET) errors.push("X_ACCESS_TOKEN_SECRET required for X publishing");
      } else if (channel === "telegram") {
        if (!process.env.TELEGRAM_BOT_TOKEN) errors.push("TELEGRAM_BOT_TOKEN required for Telegram publishing");
        if (!process.env.TELEGRAM_CHAT_ID) errors.push("TELEGRAM_CHAT_ID required for Telegram publishing");
      } else if (channel !== "none") {
        errors.push(`Unknown PUBLISH_CHANNEL: ${channel} (use 'x', 'telegram', or 'none')`);
      }
      break;
      
    case "fixture":
    default:
      // No additional requirements for fixture mode
      break;
  }
  
  return { valid: errors.length === 0, errors, warnings };
}

/**
 * Prints validation result to console
 */
export function printValidationResult(result: ValidationResult, mode: string): void {
  if (result.errors.length > 0) {
    console.error(`[VALIDATION] ${mode} mode validation failed:`);
    for (const err of result.errors) {
      console.error(`  ✗ ${err}`);
    }
  }
  
  if (result.warnings.length > 0) {
    console.warn(`[VALIDATION] ${mode} mode warnings:`);
    for (const warn of result.warnings) {
      console.warn(`  ⚠ ${warn}`);
    }
  }
  
  if (result.errors.length === 0 && result.warnings.length === 0) {
    console.log(`[VALIDATION] ${mode} mode: OK`);
  }
}

/**
 * Validates all env and exits if invalid (for CLI entry points)
 */
export function validateEnvOrExit(mode: "fixture" | "live" | "scheduler" | "publish"): void {
  loadEnvFile();
  const result = validateEnvForMode(mode);
  printValidationResult(result, mode);
  
  if (!result.valid) {
    console.error(`\nMissing required configuration for ${mode} mode.`);
    console.error("Check .env.example for all available options.");
    process.exit(1);
  }
}

/**
 * Rate limiter for API calls
 */
export class RateLimiter {
  private requests: number[] = [];
  private readonly maxRequests: number;
  private readonly windowMs: number;
  
  constructor(maxRequests: number = 10, windowMs: number = 60000) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
  }
  
  async waitIfNeeded(): Promise<void> {
    const now = Date.now();
    // Remove old requests outside the window
    this.requests = this.requests.filter(t => now - t < this.windowMs);
    
    if (this.requests.length >= this.maxRequests) {
      const oldest = this.requests[0];
      const waitTime = this.windowMs - (now - oldest) + 100; // Small buffer
      console.log(`[RATE LIMIT] Waiting ${waitTime}ms (${this.requests.length}/${this.maxRequests} requests in window)`);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }
    
    this.requests.push(Date.now());
  }
}

/**
 * Retry helper with exponential backoff
 */
export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  options: {
    maxRetries?: number;
    baseDelayMs?: number;
    maxDelayMs?: number;
    retryableErrors?: (error: Error) => boolean;
    onRetry?: (error: Error, attempt: number) => void;
  } = {}
): Promise<T> {
  const {
    maxRetries = 3,
    baseDelayMs = 1000,
    maxDelayMs = 10000,
    retryableErrors = () => true,
    onRetry,
  } = options;
  
  let lastError: Error;
  
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      
      if (attempt === maxRetries || !retryableErrors(lastError)) {
        throw lastError;
      }
      
      const delay = Math.min(baseDelayMs * Math.pow(2, attempt - 1), maxDelayMs);
      
      if (onRetry) {
        onRetry(lastError, attempt);
      } else {
        console.warn(`[RETRY] Attempt ${attempt}/${maxRetries} failed: ${lastError.message}. Retrying in ${delay}ms...`);
      }
      
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
  
  throw lastError!;
}
