/* ==========================================================================
   indexnow.mjs — tell IndexNow engines (Bing/Copilot, Yandex, Seznam,
   Naver, Yep) which URLs changed. Google does not use IndexNow.

   The key file is site/<key>.txt (32 hex chars, content = the key), served
   at https://www.thecreativevault.co/<key>.txt. It must be LIVE before a
   submission, so run this only after a deploy.

   Usage (from site/):
     node tools/indexnow.mjs                     dry run: prints what it would send
     node tools/indexnow.mjs --submit            submit every sitemap URL
     node tools/indexnow.mjs --submit --since=2026-12-12
                                                 only URLs whose <lastmod> >= date
   This is a production action: do not run --submit from a branch preview.
   ========================================================================== */

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const SITE = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const HOST = "www.thecreativevault.co";
const SUBMIT = process.argv.includes("--submit");
const since = (process.argv.find(a => a.startsWith("--since=")) || "").slice(8);

const keyFile = readdirSync(SITE).find(n => /^[a-f0-9]{32}\.txt$/.test(n) && readFileSync(join(SITE, n), "utf8").trim() === n.slice(0, 32));
if (!keyFile) { console.error("indexnow: no key file (site/<32 hex>.txt containing its own name) found."); process.exit(1); }
const key = keyFile.slice(0, 32);

const xml = readFileSync(join(SITE, "sitemap.xml"), "utf8");
const urls = [...xml.matchAll(/<url>\s*<loc>([^<]+)<\/loc>\s*(?:<lastmod>([^<]+)<\/lastmod>)?/g)]
  .filter(m => !since || (m[2] && m[2] >= since))
  .map(m => m[1])
  .filter(u => u.startsWith(`https://${HOST}/`));

const body = { host: HOST, key, keyLocation: `https://${HOST}/${keyFile}`, urlList: urls.slice(0, 10000) };
console.log(`indexnow: ${urls.length} URL(s)${since ? ` with lastmod >= ${since}` : ""}, key ${keyFile}`);
if (!SUBMIT) { console.log("dry run — add --submit to send.\n" + urls.join("\n")); process.exit(0); }
if (!urls.length) { console.log("nothing to submit."); process.exit(0); }

const res = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "content-type": "application/json; charset=utf-8" },
  body: JSON.stringify(body)
});
console.log(`indexnow: HTTP ${res.status} ${res.statusText}`);
if (res.status !== 200 && res.status !== 202) process.exit(1);
