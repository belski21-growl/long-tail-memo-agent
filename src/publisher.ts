/**
 * Publisher Module - X / Telegram (stub)
 * Ready for integration when user selects a channel
 * NEVER posts anything until user picks a channel
 */

import type { MemoDraft } from "./types.ts";

export type PublishChannel = "x" | "telegram" | "none";

export interface PublisherConfig {
  channel: PublishChannel;
  xApiKey?: string;
  xApiSecret?: string;
  xAccessToken?: string;
  xAccessTokenSecret?: string;
  telegramBotToken?: string;
  telegramChatId?: string;
}

export function loadPublisherConfigFromEnv(): PublisherConfig {
  const channel = (process.env.PUBLISH_CHANNEL as PublishChannel) || "none";
  
  return {
    channel,
    xApiKey: process.env.X_API_KEY,
    xApiSecret: process.env.X_API_SECRET,
    xAccessToken: process.env.X_ACCESS_TOKEN,
    xAccessTokenSecret: process.env.X_ACCESS_TOKEN_SECRET,
    telegramBotToken: process.env.TELEGRAM_BOT_TOKEN,
    telegramChatId: process.env.TELEGRAM_CHAT_ID,
  };
}

export function validatePublisherConfig(config: PublisherConfig): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  
  if (config.channel === "x") {
    if (!config.xApiKey || !config.xApiSecret || !config.xAccessToken || !config.xAccessTokenSecret) {
      errors.push("X publishing requires X_API_KEY, X_API_SECRET, X_ACCESS_TOKEN, X_ACCESS_TOKEN_SECRET");
    }
  }
  
  if (config.channel === "telegram") {
    if (!config.telegramBotToken || !config.telegramChatId) {
      errors.push("Telegram publishing requires TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID");
    }
  }
  
  return { valid: errors.length === 0, errors };
}

function formatMemoForPublish(memo: MemoDraft): string {
  const price = memo.price_usd !== null ? `$${memo.price_usd.toFixed(6)}` : "Tidak diketahui";
  const change = memo.price_change_24h !== null 
    ? `${memo.price_change_24h >= 0 ? "+" : ""}${memo.price_change_24h.toFixed(1)}%` 
    : "Tidak diketahui";
  const liquidity = `$${memo.liquidity_usd.toLocaleString()}`;
  
  let text = `📋 Memo Desk - ${memo.token_symbol} (${memo.token_name})\n\n`;
  text += `💰 Price: ${price} | 24h: ${change}\n`;
  text += `💧 Liquidity: ${liquidity}\n`;
  text += `🔒 Mint: ${memo.mint_authority ? "Active" : "Renounced"} | Freeze: ${memo.freeze_authority ? "Active" : "Renounced"}\n`;
  text += `👥 Top 10 Holders: ${memo.top_10_holder_pct !== null ? memo.top_10_holder_pct.toFixed(1) + "%" : "tidak diketahui"}\n`;
  text += `⚠️ Flags: ${memo.security_flags.join(", ")}\n\n`;
  text += `🔗 Pool: ${memo.pool_address}\n`;
  text += `📝 Data: CoinGecko API\n`;
  text += `✍️ Signed by agent wallet\n`;
  text += `#Solana #DeFi #DueDiligence`;
  
  return text;
}

export async function publishMemo(memo: MemoDraft, config?: PublisherConfig): Promise<{ success: boolean; message: string }> {
  const finalConfig = config || loadPublisherConfigFromEnv();
  
  // NEVER post if channel is "none" or not configured
  if (finalConfig.channel === "none") {
    return { 
      success: false, 
      message: "Publishing disabled (PUBLISH_CHANNEL=none). Set PUBLISH_CHANNEL=x or telegram to enable." 
    };
  }
  
  const validation = validatePublisherConfig(finalConfig);
  if (!validation.valid) {
    return { 
      success: false, 
      message: `Publisher config invalid: ${validation.errors.join("; ")}` 
    };
  }
  
  const text = formatMemoForPublish(memo);
  
  try {
    if (finalConfig.channel === "x") {
      // TODO: Implement X API v2 posting
      // Requires: xApiKey, xApiSecret, xAccessToken, xAccessTokenSecret
      // Endpoint: POST https://api.twitter.com/2/tweets
      console.log("[PUBLISHER] X posting not yet implemented (stub)");
      console.log("[PUBLISHER] Would post:", text.substring(0, 100) + "...");
      return { success: false, message: "X publishing not yet implemented (stub)" };
    }
    
    if (finalConfig.channel === "telegram") {
      // TODO: Implement Telegram Bot API posting
      // Requires: telegramBotToken, telegramChatId
      // Endpoint: POST https://api.telegram.org/bot<token>/sendMessage
      console.log("[PUBLISHER] Telegram posting not yet implemented (stub)");
      console.log("[PUBLISHER] Would post:", text.substring(0, 100) + "...");
      return { success: false, message: "Telegram publishing not yet implemented (stub)" };
    }
    
    return { success: false, message: `Unknown channel: ${finalConfig.channel}` };
  } catch (error) {
    return { 
      success: false, 
      message: `Publish error: ${error instanceof Error ? error.message : String(error)}` 
    };
  }
}

export async function publishMultipleMemos(memos: MemoDraft[], config?: PublisherConfig): Promise<Array<{ memoId: string; success: boolean; message: string }>> {
  const results = [];
  
  for (const memo of memos) {
    const result = await publishMemo(memo, config);
    results.push({ memoId: memo.id, ...result });
    
    // Small delay between posts to avoid rate limits
    if (memos.length > 1) {
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
  }
  
  return results;
}
