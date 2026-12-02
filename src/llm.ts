/**
 * LLM Integration Module
 * Connects to OpenAI-compatible endpoints (DeepSeek, OpenAI, local)
 * Falls back to stub LLM if config not available
 */

import type { MemoContext } from "./memo.ts";

export interface LLMConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  timeoutMs: number;
  maxRetries: number;
}

export function loadLLMConfigFromEnv(): LLMConfig | null {
  const baseUrl = process.env.LLM_BASE_URL?.trim();
  const apiKey = process.env.LLM_API_KEY?.trim();
  const model = process.env.LLM_MODEL?.trim() || "deepseek-chat";
  
  if (!baseUrl || !apiKey) {
    return null;
  }
  
  return {
    baseUrl: baseUrl.replace(/\/$/, ""), // Remove trailing slash
    apiKey,
    model,
    timeoutMs: 30000,
    maxRetries: 3,
  };
}

async function callLLMWithRetry(
  config: LLMConfig,
  messages: Array<{ role: string; content: string }>,
  attempt: number = 1
): Promise<string> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), config.timeoutMs);
  
  try {
    const response = await fetch(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        messages,
        temperature: 0.3,
        max_tokens: 2000,
      }),
      signal: controller.signal,
    });
    
    clearTimeout(timeoutId);
    
    if (!response.ok) {
      const text = await response.text();
      throw new Error(`LLM API error ${response.status}: ${text}`);
    }
    
    const data = await response.json() as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    
    const content = data.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error("LLM returned empty response");
    }
    
    return content.trim();
  } catch (error) {
    clearTimeout(timeoutId);
    
    if (attempt < config.maxRetries && error instanceof Error) {
      // Retry on network errors or 5xx errors
      const isRetryable = error.name === "AbortError" || 
                          error.message.includes("500") ||
                          error.message.includes("502") ||
                          error.message.includes("503") ||
                          error.message.includes("504") ||
                          error.message.includes("network") ||
                          error.message.includes("timeout");
      
      if (isRetryable) {
        const delay = Math.min(1000 * Math.pow(2, attempt - 1), 10000); // Exponential backoff, max 10s
        console.log(`LLM call failed (attempt ${attempt}/${config.maxRetries}), retrying in ${delay}ms: ${error.message}`);
        await new Promise(resolve => setTimeout(resolve, delay));
        return callLLMWithRetry(config, messages, attempt + 1);
      }
    }
    
    throw error;
  }
}

export async function callRealLLM(ctx: MemoContext): Promise<string> {
  const config = loadLLMConfigFromEnv();
  
  if (!config) {
    throw new Error("LLM config not available (LLM_BASE_URL and LLM_API_KEY required)");
  }
  
  const pool = ctx.pool;
  const token = pool.base_token;
  const screening = ctx.screening;
  
  // Build prompt similar to stub LLM but for real LLM
  let prompt = `Anda adalah analis token Solana. Tulis ringkasan due-diligence dalam bahasa Indonesia untuk token berikut:\n\n`;
  prompt += `TOKEN: ${token.symbol} (${token.name})\n`;
  prompt += `POOL: ${pool.address} di ${pool.dex}\n`;
  prompt += `LIKUIDITAS: $${screening.liquidity_usd.toLocaleString()}\n`;
  prompt += `UMUR POOL: ${screening.pool_age_hours.toFixed(1)} jam\n`;
  prompt += `VOLUME 24H: $${pool.volume_usd_h24.toLocaleString()}\n`;
  
  if (ctx.tokenPrice !== null) {
    prompt += `HARGA: $${ctx.tokenPrice.toFixed(6)}\n`;
  } else {
    prompt += `HARGA: tidak diketahui\n`;
  }
  
  if (ctx.priceChange24h !== null) {
    prompt += `PERUBAHAN 24H: ${ctx.priceChange24h >= 0 ? "+" : ""}${ctx.priceChange24h.toFixed(1)}%\n`;
  } else {
    prompt += `PERUBAHAN 24H: tidak diketahui\n`;
  }
  
  if (ctx.tokenDetail) {
    prompt += `MINT AUTHORITY: ${ctx.tokenDetail.mint_authority ? "AKTIF (" + ctx.tokenDetail.mint_authority.slice(0, 8) + "...)" : "diserahkan"}\n`;
    prompt += `FREEZE AUTHORITY: ${ctx.tokenDetail.freeze_authority ? "AKTIF (" + ctx.tokenDetail.freeze_authority.slice(0, 8) + "...)" : "diserahkan"}\n`;
  } else {
    prompt += `MINT AUTHORITY: tidak diketahui\n`;
    prompt += `FREEZE AUTHORITY: tidak diketahui\n`;
  }
  
  prompt += `TOP 10 HOLDER: ${screening.top_10_holder_pct !== null ? screening.top_10_holder_pct.toFixed(1) + "%" : "tidak diketahui"}\n`;
  
  if (ctx.topHolders) {
    prompt += `JUMLAH HOLDER: ${ctx.topHolders.holders.length}\n`;
    const topHolder = ctx.topHolders.holders[0];
    if (topHolder) {
      prompt += `HOLDER TERBESAR: ${topHolder.percentage !== null ? topHolder.percentage.toFixed(1) + "%" : "tidak diketahui"} (${topHolder.address.slice(0, 8)}...)\n`;
    }
  } else {
    prompt += `JUMLAH HOLDER: tidak diketahui\n`;
  }
  
  if (ctx.categoryPeers.length > 0) {
    prompt += `\nPEER KATEGORI:\n`;
    for (const peer of ctx.categoryPeers.slice(0, 3)) {
      prompt += `- ${peer.symbol} (${peer.name}): $${peer.price_usd?.toFixed(6) ?? "tidak diketahui"}, vol $${peer.volume_24h_usd?.toLocaleString() ?? "tidak diketahui"}\n`;
    }
  }
  
  prompt += `\nTulis ringkasan terstruktur dengan bagian: OVERVIEW, PRICE & MARKET, LIQUIDITY & TRADING, SECURITY, HOLDER DISTRIBUTION, CATEGORY PEERS.`;
  prompt += `Gunakan "tidak diketahui" untuk data yang tidak tersedia.`;
  prompt += `Tambahkan disclaimer: "Not financial advice. Data by CoinGecko API."`;
  
  const messages = [
    { role: "system", content: "Anda adalah analis crypto yang menulis memo due-diligence ringkas, faktual, dan terstruktur. Selalu gunakan data yang diberikan, jangan mengarang." },
    { role: "user", content: prompt },
  ];
  
  return callLLMWithRetry(config, messages);
}

/**
 * Main LLM caller - tries real LLM first, falls back to stub
 */
export async function callLLM(ctx: MemoContext): Promise<string> {
  const config = loadLLMConfigFromEnv();
  
  if (config) {
    try {
      console.log("[LLM] Calling real LLM...");
      const result = await callRealLLM(ctx);
      console.log("[LLM] Real LLM response received");
      return result;
    } catch (error) {
      console.warn("[LLM] Real LLM failed, falling back to stub:", error instanceof Error ? error.message : String(error));
    }
  } else {
    console.log("[LLM] No LLM config, using stub");
  }
  
  // Fallback to stub
  return callStubLLM(ctx);
}

// Stub LLM (copied from memo.ts for fallback)
async function callStubLLM(ctx: MemoContext): Promise<string> {
  const pool = ctx.pool;
  const token = pool.base_token;
  const screening = ctx.screening;
  
  let summary = `MEMO DRAFT (stub LLM) - ${token.symbol} (${token.name})\n\n`;
  summary += `OVERVIEW\n`;
  summary += `Pool ${pool.address.slice(0, 8)}... on ${pool.dex} with $${screening.liquidity_usd.toLocaleString()} liquidity. `;
  summary += `Pool age: ${screening.pool_age_hours.toFixed(1)} hours.\n\n`;

  summary += `PRICE & MARKET\n`;
  if (ctx.tokenPrice !== null) {
    summary += `Current price: $${ctx.tokenPrice.toFixed(6)}. `;
  } else {
    summary += `Current price: tidak diketahui. `;
  }
  if (ctx.priceChange24h !== null) {
    summary += `24h change: ${ctx.priceChange24h >= 0 ? "+" : ""}${ctx.priceChange24h.toFixed(1)}%. `;
  } else {
    summary += `24h change: tidak diketahui. `;
  }
  summary += `24h volume: $${pool.volume_usd_h24.toLocaleString()}.\n\n`;

  summary += `LIQUIDITY & TRADING\n`;
  summary += `Liquidity: $${screening.liquidity_usd.toLocaleString()} (${screening.liquidity_usd >= 10000 ? "passes" : "below"} minimum threshold). `;
  summary += `Recent trades: ${ctx.trades?.trades.length ?? 0} in last period.\n\n`;

  summary += `SECURITY\n`;
  if (ctx.tokenDetail) {
    summary += `Mint authority: ${ctx.tokenDetail.mint_authority ? "ACTIVE - " + ctx.tokenDetail.mint_authority.slice(0, 8) + "..." : "renounced"}. `;
    summary += `Freeze authority: ${ctx.tokenDetail.freeze_authority ? "ACTIVE - " + ctx.tokenDetail.freeze_authority.slice(0, 8) + "..." : "renounced"}. `;
  } else {
    summary += `Mint authority: tidak diketahui. Freeze authority: tidak diketahui. `;
  }
  summary += `Top 10 holders: ${screening.top_10_holder_pct !== null ? screening.top_10_holder_pct.toFixed(1) + "%" : "tidak diketahui"} of supply.\n\n`;

  summary += `HOLDER DISTRIBUTION\n`;
  if (ctx.topHolders) {
    summary += `${ctx.topHolders.holders.length} holders tracked. `;
    const topHolder = ctx.topHolders.holders[0];
    if (topHolder) {
      summary += `Largest holder: ${topHolder.percentage !== null ? topHolder.percentage.toFixed(1) + "%" : "tidak diketahui"} (${topHolder.address.slice(0, 8)}...). `;
    }
  } else {
    summary += `Holder data: tidak diketahui. `;
  }
  summary += `\n`;

  summary += `CATEGORY PEERS\n`;
  if (ctx.categoryPeers.length > 0) {
    for (const peer of ctx.categoryPeers.slice(0, 3)) {
      summary += `- ${peer.symbol} (${peer.name}): $${peer.price_usd?.toFixed(6) ?? "tidak diketahui"}, vol $${peer.volume_24h_usd?.toLocaleString() ?? "tidak diketahui"}\n`;
    }
  } else {
    summary += `Peer data: tidak diketahui\n`;
  }

  summary += `\n---\n`;
  summary += `DISCLAIMER: This memo is generated by an automated agent using CoinGecko data (fixtures in Fase 1). `;
  summary += `All figures are sourced from CoinGecko API endpoints as cited. `;
  summary += `Claims without data are marked "tidak diketahui". `;
  summary += `Not financial advice.`;

  return summary;
}
