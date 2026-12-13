/* ==========================================================================
   check-links.mjs — find dead, moved and slow resource links.

   Reads every record the site shows (same loading as stamp-counts.mjs),
   checks each unique URL once with a polite crawler (HEAD first, GET when a
   server refuses HEAD), and writes a report to docs/link-check/ — outside
   site/, so it is never published.

   It reports only. It never edits the database: a redirect may be a
   harmless trailing-slash hop, a 403 may be bot protection on a live site.
   A person decides, and when they have checked a link they may record it in
   the source JSON as  "verifiedOn": "YYYY-MM-DD"  (shown on the site as
   "Link checked").

   Usage (from site/):
     node tools/check-links.mjs --limit=20            first 20 unique URLs
     node tools/check-links.mjs --sample=20           20 random unique URLs
     node tools/check-links.mjs --category="Music"    one category
     node tools/check-links.mjs                       everything (~2,000 URLs; ~10 min)
   Options: --concurrency=6 (max 12) --timeout=15000 (ms)
   ========================================================================== */

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const SITE = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const OUT_DIR = join(SITE, "..", "docs", "link-check");
const arg = (name, fallback) => {
  const hit = process.argv.find(a => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};
const LIMIT = Number(arg("limit", 0));
const SAMPLE = Number(arg("sample", 0));
const CATEGORY = arg("category", "");
const CONCURRENCY = Math.min(12, Math.max(1, Number(arg("concurrency", 6))));
const TIMEOUT = Math.max(3000, Number(arg("timeout", 15000)));
const UA = "Mozilla/5.0 (compatible; CreativeVaultLinkCheck/1.0; +https://www.thecreativevault.co/)";

const ctx = vm.createContext({ console });
for (const file of ["data/schema.js", "data/generated-resources.js", "data/resources.js"]) {
  vm.runInContext(readFileSync(join(SITE, file), "utf8"), ctx, { filename: file });
}
let records = vm.runInContext("resources", ctx);
if (CATEGORY) records = records.filter(r => (r.categories || []).includes(CATEGORY));

/* One check per URL; remember every record that uses it. */
const byUrl = new Map();
for (const r of records) {
  const u = String(r.website || "").trim();
  if (!/^https?:\/\//i.test(u)) continue;
  if (!byUrl.has(u)) byUrl.set(u, []);
  byUrl.get(u).push(r.title);
}
let urls = [...byUrl.keys()];
if (SAMPLE) urls = urls.map(u => [Math.random(), u]).sort((a, b) => a[0] - b[0]).slice(0, SAMPLE).map(x => x[1]);
else if (LIMIT) urls = urls.slice(0, LIMIT);

const hostOf = u => { try { return new URL(u).hostname; } catch { return ""; } };

async function request(url, method) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT);
  try {
    const res = await fetch(url, { method, redirect: "follow", signal: ctl.signal, headers: { "user-agent": UA, accept: "text/html,*/*;q=0.8" } });
    if (method === "GET") { try { await res.body?.cancel(); } catch {} }
    return { status: res.status, finalUrl: res.url, redirected: res.redirected };
  } finally { clearTimeout(timer); }
}

async function check(url) {
  const started = Date.now();
  try {
    let r = await request(url, "HEAD");
    if (r.status === 405 || r.status === 403 || r.status === 501 || r.status === 400 || r.status >= 500) {
      try { r = await request(url, "GET"); } catch {}
    }
    const kind = r.status >= 200 && r.status < 300 ? (r.redirected && normalise(r.finalUrl) !== normalise(url) ? "redirected" : "ok")
      : r.status === 401 || r.status === 403 || r.status === 429 ? "blocked"
      : "broken";
    return { url, kind, status: r.status, finalUrl: r.redirected ? r.finalUrl : "", ms: Date.now() - started };
  } catch (e) {
    const timeout = e && (e.name === "AbortError" || /abort/i.test(String(e.message)));
    return { url, kind: timeout ? "timeout" : "error", status: 0, error: timeout ? `no answer in ${TIMEOUT} ms` : String((e && e.cause && e.cause.code) || e.message || e), ms: Date.now() - started };
  }
}
const normalise = u => String(u).replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "").toLowerCase();

/* Polite: at most CONCURRENCY requests in flight, never two to one host. */
const busyHosts = new Set();
const queue = urls.slice();
const results = [];
async function worker() {
  while (queue.length) {
    const i = queue.findIndex(u => !busyHosts.has(hostOf(u)));
    if (i < 0) { await new Promise(r => setTimeout(r, 150)); continue; }
    const [url] = queue.splice(i, 1);
    const host = hostOf(url);
    busyHosts.add(host);
    const res = await check(url);
    busyHosts.delete(host);
    res.titles = byUrl.get(url);
    results.push(res);
    process.stdout.write(`\r${results.length}/${urls.length} checked`);
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker));
process.stdout.write("\n");

const order = ["broken", "error", "timeout", "blocked", "redirected", "ok"];
results.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || a.url.localeCompare(b.url));
const counts = Object.fromEntries(order.map(k => [k, results.filter(r => r.kind === k).length]));
const stamp = new Date().toISOString();
const scope = SAMPLE ? `random sample of ${SAMPLE}` : LIMIT ? `first ${LIMIT}` : CATEGORY ? `category "${CATEGORY}"` : "all";

mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(join(OUT_DIR, "latest.json"), JSON.stringify({ checkedAt: stamp, scope, uniqueUrls: urls.length, counts, results }, null, 2) + "\n");
const md = [
  "# Link check report",
  "",
  `Checked ${stamp} · scope: ${scope} · ${urls.length} unique URL(s) of ${byUrl.size} · concurrency ${CONCURRENCY}, timeout ${TIMEOUT} ms`,
  "",
  "| Result | Count |", "|---|---|",
  ...order.map(k => `| ${k} | ${counts[k]} |`),
  "",
  "`blocked` (401/403/429) usually means bot protection on a live site — check by hand before acting. `redirected` lists the final URL; update the record if the move is permanent.",
  "",
  "| Result | Status | Resource(s) | URL | Final URL / error |", "|---|---|---|---|---|",
  ...results.filter(r => r.kind !== "ok").map(r => `| ${r.kind} | ${r.status || ""} | ${r.titles.join("; ").replace(/\|/g, "/")} | ${r.url} | ${r.finalUrl || r.error || ""} |`),
  ""
].join("\n");
writeFileSync(join(OUT_DIR, "latest.md"), md);
console.log(`check-links: ${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(", ")} → docs/link-check/latest.md`);
