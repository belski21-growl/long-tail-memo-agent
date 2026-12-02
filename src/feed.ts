/**
 * Feed UI Web Server
 * Displays memos from output/ in Listings Desk style feed
 * Built-in Node HTTP server, zero dependencies
 */

import { createServer, IncomingMessage, ServerResponse } from "http";
import { readFileSync, readdirSync, existsSync, statSync } from "fs";
import { join, extname } from "path";
import { fileURLToPath } from "url";
import { publicKeyBase64ToBase58 } from "./wallet.ts";

const __dirname = join(fileURLToPath(import.meta.url), "..");
const OUTPUT_DIR = join(process.cwd(), "output");
const PUBLIC_DIR = join(__dirname, "..", "public");

interface MemoDraft {
  id: string;
  pool_address: string;
  token_address: string;
  token_symbol: string;
  token_name: string;
  timestamp: string;
  price_usd: number | null;
  price_change_24h: number | null;
  liquidity_usd: number;
  volume_24h_usd: number;
  pool_age_hours: number;
  mint_authority: string | null;
  freeze_authority: string | null;
  top_10_holder_pct: number | null;
  holder_count: number;
  category_peers: CategoryPeer[];
  security_flags: string[];
  data_sources: DataSource[];
  llm_summary: string;
  signature?: string;
}

interface CategoryPeer {
  symbol: string;
  name: string;
  price_usd: number | null;
  market_cap_usd: number | null;
  volume_24h_usd: number | null;
  liquidity_usd: number | null;
  source: string;
}

interface DataSource {
  field: string;
  value: string | number | null;
  source: string;
  endpoint: string;
  timestamp: string;
}

export function loadMemos(): MemoDraft[] {
  if (!existsSync(OUTPUT_DIR)) return [];
  
  const files = readdirSync(OUTPUT_DIR)
    .filter(f => f.startsWith("memo_") && f.endsWith(".json"))
    .sort((a, b) => statSync(join(OUTPUT_DIR, b)).mtimeMs - statSync(join(OUTPUT_DIR, a)).mtimeMs);
  
  return files.map(file => {
    const content = readFileSync(join(OUTPUT_DIR, file), "utf8");
    return JSON.parse(content) as MemoDraft;
  });
}

function formatPrice(price: number | null): string {
  if (price === null) return "Tidak diketahui";
  if (price < 0.0001) return "$" + price.toFixed(8);
  if (price < 0.01) return "$" + price.toFixed(6);
  if (price < 1) return "$" + price.toFixed(4);
  return "$" + price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatNumber(num: number): string {
  if (num >= 1e9) return "$" + (num / 1e9).toFixed(2) + "B";
  if (num >= 1e6) return "$" + (num / 1e6).toFixed(2) + "M";
  if (num >= 1e3) return "$" + (num / 1e3).toFixed(2) + "K";
  return "$" + num.toLocaleString();
}

function formatPercent(pct: number | null): string {
  return pct !== null ? pct.toFixed(1) + "%" : "Tidak diketahui";
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "\u0026amp;")
    .replace(/</g, "\u0026lt;")
    .replace(/>/g, "\u0026gt;")
    .replace(/"/g, "\u0026quot;")
    .replace(/'/g, "\u0026#039;");
}

function renderMemoCard(memo: MemoDraft, agentWalletPublic: string): string {
  const price = formatPrice(memo.price_usd);
  const priceChange = memo.price_change_24h !== null 
    ? (memo.price_change_24h >= 0 ? "+" : "") + memo.price_change_24h.toFixed(1) + "%"
    : "Tidak diketahui";
  const liquidity = formatNumber(memo.liquidity_usd);
  const volume = formatNumber(memo.volume_24h_usd);
  const poolAge = memo.pool_age_hours.toFixed(1);
  const holderPct = formatPercent(memo.top_10_holder_pct);
  const mintStatus = memo.mint_authority ? "ACTIVE (" + memo.mint_authority.slice(0, 8) + "...)" : "Renounced";
  const freezeStatus = memo.freeze_authority ? "ACTIVE (" + memo.freeze_authority.slice(0, 8) + "...)" : "Renounced";
  
  const sourceLinks = memo.data_sources.map(s => 
    "<li><strong>" + escapeHtml(s.field) + ":</strong> " + escapeHtml(String(s.value)) + " <em>(" + escapeHtml(s.endpoint) + ")</em></li>"
  ).join("");
  
  const securityFlags = memo.security_flags.map(f => 
    "<span class=\"flag\">" + escapeHtml(f) + "</span>"
  ).join("");
  
  const peers = memo.category_peers.map(p => 
    "<li>" + escapeHtml(p.symbol) + " (" + escapeHtml(p.name) + "): " + formatPrice(p.price_usd) + ", Vol: " + (p.volume_24h_usd !== null ? formatNumber(p.volume_24h_usd) : "Tidak diketahui") + " <em>(" + escapeHtml(p.source) + ")</em></li>"
  ).join("");

  return (
    "<article class=\"memo-card\">" +
      "<header class=\"memo-header\">" +
        "<h2 class=\"token-title\">" +
          escapeHtml(memo.token_symbol) + " <span class=\"token-name\">(" + escapeHtml(memo.token_name) + ")</span>" +
        "</h2>" +
        "<div class=\"meta\">" +
          "<span class=\"badge\">Pool: " + escapeHtml(memo.pool_address.slice(0, 12)) + "...</span>" +
          "<span class=\"badge\">Token: " + escapeHtml(memo.token_address.slice(0, 12)) + "...</span>" +
          "<span class=\"timestamp\">" + new Date(memo.timestamp).toLocaleString() + "</span>" +
        "</div>" +
      "</header>" +
      
      "<section class=\"memo-metrics\">" +
        "<div class=\"metric\"><label>Price</label><value>" + price + "</value></div>" +
        "<div class=\"metric\"><label>24h Change</label><value>" + priceChange + "</value></div>" +
        "<div class=\"metric\"><label>Liquidity</label><value>" + liquidity + "</value></div>" +
        "<div class=\"metric\"><label>24h Volume</label><value>" + volume + "</value></div>" +
        "<div class=\"metric\"><label>Pool Age</label><value>" + poolAge + " hours</value></div>" +
        "<div class=\"metric\"><label>Top 10 Holders</label><value>" + holderPct + "</value></div>" +
      "</section>" +
      
      "<section class=\"memo-security\">" +
        "<h3>Security Flags</h3>" +
        "<div class=\"flags\">" +
          "<span class=\"flag\">Mint Authority: " + escapeHtml(mintStatus) + "</span>" +
          "<span class=\"flag\">Freeze Authority: " + escapeHtml(freezeStatus) + "</span>" +
          securityFlags +
        "</div>" +
      "</section>" +
      
      "<section class=\"memo-peers\">" +
        "<h3>Category Peers</h3>" +
        "<ul class=\"peer-list\">" +
          (peers || "<li>Tidak diketahui</li>") +
        "</ul>" +
      "</section>" +
      
      "<section class=\"memo-sources\">" +
        "<h3>Source Data</h3>" +
        "<ul class=\"source-list\">" +
          (sourceLinks || "<li>Tidak ada data</li>") +
        "</ul>" +
      "</section>" +
      
      "<section class=\"memo-signature\">" +
        "<h3>Signature</h3>" +
        "<div class=\"sig-block\"><code>" + escapeHtml(memo.signature || "Tidak ditandatangani") + "</code></div>" +
        "<p class=\"agent-wallet\">Agent Wallet: <code>" + escapeHtml(agentWalletPublic) + "</code></p>" +
      "</section>" +
      
      "<section class=\"memo-summary\">" +
        "<h3>Summary</h3>" +
        "<pre>" + escapeHtml(memo.llm_summary) + "</pre>" +
      "</section>" +
    "</article>"
  );
}

export function renderFeed(memos: MemoDraft[], agentWalletPublic: string): string {
  const memoCards = memos.map(m => renderMemoCard(m, agentWalletPublic)).join("");
  
  if (memos.length === 0) {
    return (
      "<div class=\"empty-state\">" +
        "<h2>Belum ada memo</h2>" +
        "<p>Jalankan agent untuk menghasilkan memo: <code>node --experimental-strip-types src/index.ts</code></p>" +
      "</div>"
    );
  }
  
  return memoCards;
}

export function getAgentWalletPublic(): string {
  const envPath = join(process.cwd(), ".env");
  if (existsSync(envPath)) {
    const content = readFileSync(envPath, "utf8");
    const match = content.match(/AGENT_WALLET_PUBLIC=([^\n]+)/);
    // Show the Solana base58 address, not the base64 storage form
    if (match) return publicKeyBase64ToBase58(match[1].trim());
  }
  return "Tidak diketahui";
}

function serveStatic(req: IncomingMessage, res: ServerResponse): boolean {
  if (req.url === "/") return false;
  
  const urlPath = (req.url || "").split("?")[0];
  const filePath = join(PUBLIC_DIR, urlPath.slice(1));
  
  if (!existsSync(filePath) || !statSync(filePath).isFile()) return false;
  
  const ext = extname(filePath).toLowerCase();
  const mimeTypes = {
    ".css": "text/css",
    ".js": "application/javascript",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".gif": "image/gif",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
  };
  
  res.writeHead(200, { "Content-Type": mimeTypes[ext] || "application/octet-stream" });
  res.end(readFileSync(filePath));
  return true;
}

export const HTML_TEMPLATE = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Memo Desk - Listings Feed</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; line-height: 1.6; color: #1a1a1a; background: #f5f5f5; padding: 20px; }
    .container { max-width: 1000px; margin: 0 auto; }
    header { margin-bottom: 30px; padding-bottom: 20px; border-bottom: 2px solid #e0e0e0; }
    h1 { font-size: 1.8rem; color: #1a1a1a; }
    .subtitle { color: #666; margin-top: 4px; }
    .memo-card { background: white; border-radius: 8px; padding: 24px; margin-bottom: 20px; box-shadow: 0 2px 8px rgba(0,0,0,0.08); }
    .memo-header { margin-bottom: 20px; padding-bottom: 16px; border-bottom: 1px solid #eee; }
    .token-title { font-size: 1.4rem; font-weight: 600; color: #1a1a1a; }
    .token-name { font-weight: 400; color: #666; font-size: 1rem; }
    .meta { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; font-size: 0.85rem; color: #888; }
    .badge { background: #f0f0f0; padding: 2px 8px; border-radius: 4px; font-family: monospace; }
    .timestamp { font-family: monospace; }
    .memo-metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 16px; margin-bottom: 20px; }
    .metric { background: #fafafa; padding: 16px; border-radius: 6px; }
    .metric label { display: block; font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.5px; color: #888; margin-bottom: 4px; }
    .metric value { font-size: 1.1rem; font-weight: 600; color: #1a1a1a; }
    .memo-security h3, .memo-peers h3, .memo-sources h3, .memo-signature h3, .memo-summary h3 { font-size: 0.95rem; font-weight: 600; margin-bottom: 12px; color: #333; }
    .flags { display: flex; flex-wrap: wrap; gap: 8px; }
    .flag { background: #fff3e0; color: #e65100; padding: 6px 12px; border-radius: 20px; font-size: 0.8rem; }
    .peer-list, .source-list { list-style: none; font-size: 0.9rem; }
    .peer-list li, .source-list li { padding: 8px 0; border-bottom: 1px solid #f0f0f0; }
    .peer-list li:last-child, .source-list li:last-child { border-bottom: none; }
    .peer-list em, .source-list em { color: #888; font-size: 0.8rem; }
    .sig-block { background: #1a1a1a; color: #4ade80; padding: 12px; border-radius: 6px; font-size: 0.8rem; word-break: break-all; margin-bottom: 12px; }
    .agent-wallet { font-size: 0.85rem; color: #666; }
    .agent-wallet code { background: #f0f0f0; padding: 2px 6px; border-radius: 4px; font-family: monospace; }
    .memo-summary pre { background: #fafafa; padding: 16px; border-radius: 6px; font-size: 0.85rem; white-space: pre-wrap; overflow-x: auto; max-height: 300px; overflow-y: auto; }
    .empty-state { text-align: center; padding: 60px 20px; color: #888; }
    .empty-state code { background: #f0f0f0; padding: 2px 8px; border-radius: 4px; }
    .attribution { text-align: center; margin-top: 40px; padding-top: 20px; border-top: 1px solid #e0e0e0; color: #888; font-size: 0.85rem; }
    .attribution a { color: #0066cc; text-decoration: none; }
    .attribution a:hover { text-decoration: underline; }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <h1>Memo Desk</h1>
      <p class="subtitle">Listings Feed - Solana Token Due Diligence Memos</p>
    </header>
    <main id="feed">
      {{FEED_CONTENT}}
    </main>
    <footer class="attribution">
      Data by <a href="https://www.coingecko.com/en/api" target="_blank">CoinGecko API</a> | Built for Long Tail hackathon (CoinGecko x Superteam)
    </footer>
  </div>
</body>
</html>`;

export function startFeedServer(port: number = 3000): void {
  const server = createServer((req, res) => {
    // Serve static files
    if (serveStatic(req, res)) return;
    
    // Serve feed HTML
    if (req.url === "/" || req.url === "/feed") {
      const memos = loadMemos();
      const agentWalletPublic = getAgentWalletPublic();
      const feedContent = renderFeed(memos, agentWalletPublic);
      const html = HTML_TEMPLATE.replace("{{FEED_CONTENT}}", feedContent);
      
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(html);
      return;
    }
    
    // API endpoint for JSON
    if (req.url === "/api/memos") {
      const memos = loadMemos();
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(memos, null, 2));
      return;
    }
    
    // 404
    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("Not found");
  });
  
  server.listen(port, () => {
    console.log("Feed UI running at http://localhost:" + port);
    console.log("API endpoint: http://localhost:" + port + "/api/memos");
  });
}

// CLI entry point
if (import.meta.url === "file://" + process.argv[1]) {
  const port = process.env.FEED_PORT ? Number(process.env.FEED_PORT) : 3000;
  startFeedServer(port);
}
