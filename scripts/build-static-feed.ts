/**
 * Generate a static snapshot of the Memo Desk feed (live memos only)
 * for GitHub Pages. Run with: node --experimental-strip-types scripts/build-static-feed.ts
 * Output: docs/index.html
 */
import { writeFileSync, mkdirSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { loadMemos, renderFeed, getAgentWalletPublic, HTML_TEMPLATE } from "../src/feed.ts";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");

// Fixture symbols from local test runs - never publish those.
const FIXTURE_SYMBOLS = new Set(["FIXT", "NEW"]);

const all = loadMemos();
const live = all.filter((m) => !FIXTURE_SYMBOLS.has(m.token_symbol));
console.log(`Memos total: ${all.length}, live: ${live.length}`);
for (const m of live) {
  console.log(`- ${m.token_symbol} ${m.token_name} | ${m.timestamp} | signed: ${Boolean(m.signature)}`);
}

const html = HTML_TEMPLATE.replace("{{FEED_CONTENT}}", renderFeed(live, getAgentWalletPublic()));
mkdirSync(join(root, "docs"), { recursive: true });
writeFileSync(join(root, "docs", "index.html"), html, "utf8");
console.log(`Wrote docs/index.html (${html.length} bytes)`);
