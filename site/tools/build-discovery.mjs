/* ==========================================================================
   build-discovery.mjs — make the library readable without JavaScript.

   Why: until 2026-12 the static HTML of the 18 category pages carried a
   sample of 24 cards each, and the remaining ~1,750 records existed only in
   data/generated-resources.js, which the homepage renders in the browser.
   Search crawlers and AI answer engines that do not run that script (most
   of them) could not see three quarters of the library.

   What it does, every `npm run compile`, idempotently:
   1. Category pages: keeps the hand-picked cards exactly as they are and
      appends every other record of that category as the same card markup,
      marked data-more. A tiny inline script folds the extra cards behind a
      "Show all" button for visitors with JS, so the first screen looks as it
      always did; without JS (crawlers, reader modes) every card is visible.
      Counts in the hero, meta description and JSON-LD are refreshed.
   2. Topic pages (tools/topics.mjs): one page per common question that the
      data genuinely answers with >= MIN_ITEMS entries — intro, grouped
      comparison tables from the records, ItemList JSON-LD.
   3. Links to the topic pages from the homepage, Explore and the related
      category pages; the Ricketts University note on the Learning page.
   4. Homepage JSON-LD: Organization + founder → Ellis Ricketts' canonical
      Person @id (docs/ai-discovery/README.md).
   5. sitemap.xml (new pages, lastmod = date the page content last changed)
      and llms.txt.

   Usage:  node tools/build-discovery.mjs [--date=YYYY-MM-DD] [--preview]
   ========================================================================== */

import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import vm from "node:vm";
import { execFileSync } from "node:child_process";
import { TOPICS, MIN_ITEMS } from "./topics.mjs";

const SITE = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const ORIGIN = "https://www.thecreativevault.co";
const ORG_ID = `${ORIGIN}/#organization`;
const WEBSITE_ID = `${ORIGIN}/#website`;
const ELLIS = { "@type": "Person", "@id": "https://www.ellisricketts.com/#person", name: "Ellis Ricketts", url: "https://www.ellisricketts.com/" };
const RU_URL = "https://rickettsuniversity.com/";

const argDate = (process.argv.find(a => a.startsWith("--date=")) || "").slice(7);
const TODAY = /^\d{4}-\d{2}-\d{2}$/.test(argDate) ? argDate : new Date().toLocaleDateString("en-CA"); // local calendar date, YYYY-MM-DD
const PREVIEW = process.argv.includes("--preview");

/* ------------------------------------------------------------------ data */
const ctx = vm.createContext({ console });
for (const file of ["data/schema.js", "data/generated-resources.js", "data/resources.js"]) {
  vm.runInContext(readFileSync(join(SITE, file), "utf8"), ctx, { filename: file });
}
const ALL = vm.runInContext("resources", ctx);
if (!ALL.length) { console.error("build-discovery: 0 resources — refusing to run."); process.exit(1); }

const META_FILE = join(SITE, "data/compile-meta.json");
const DECLARED = existsSync(META_FILE) ? JSON.parse(readFileSync(META_FILE, "utf8")).declaredPlatforms || {} : {};

/* Records that must never be presented as real resources. */
const isPlaceholder = r => /^example resource$/i.test(r.title) || /replace with a real resource/i.test(r.shortDescription || "");
const RECORDS = ALL.filter(r => !isPlaceholder(r));

/* ------------------------------------------------------------- helpers */
const esc = v => String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const unesc = v => String(v).replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const norm = v => String(v || "").toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, " ").trim();
const fmt = n => Number(n).toLocaleString("en-US");
const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
const urlKey = u => { try { const x = new URL(u); return (x.hostname.replace(/^www\./, "") + x.pathname.replace(/\/$/, "")).toLowerCase(); } catch { return ""; } };
const longDate = d => new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const read = rel => readFileSync(join(SITE, rel), "utf8");
const changed = new Set();
function write(rel, text) {
  const full = join(SITE, rel);
  const old = existsSync(full) ? readFileSync(full, "utf8") : null;
  if (old === text) return false;
  if (PREVIEW) { changed.add(rel); return true; }
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, text, "utf8");
  changed.add(rel);
  return true;
}
function between(html, start, end, inner) {
  const re = new RegExp(`<!-- ${start} -->[\\s\\S]*?<!-- ${end} -->`);
  const block = `<!-- ${start} -->${inner}<!-- ${end} -->`;
  return re.test(html) ? html.replace(re, () => block) : null;
}

/* Platforms as the source declared them. The compiler fills a missing list
   with ["Browser"]; tools/compile-database.js records the real list in
   data/compile-meta.json so that guess never reaches static HTML. A lone
   "Browser" on a record whose text never mentions the web is treated as
   unknown rather than repeated. */
const WEB_CUE = /browser|online|web-based|web app|webgl|webgpu|html5|javascript|typescript|\.js\b|in the cloud|cloud-based/i;
function platformsOf(r) {
  const raw = DECLARED[r.id] || r.platforms || [];
  const out = [];
  for (let p of raw) {
    p = String(p).trim();
    if (!p || /^(true|false|null|undefined|software|hardware|enterprise)$/i.test(p)) continue;
    if (/^macos$/i.test(p)) p = "Mac";
    if (/^web$/i.test(p)) p = "Browser";
    if (!out.includes(p)) out.push(p);
  }
  if (out.length === 1 && out[0] === "Browser" && !WEB_CUE.test(`${r.title} ${r.shortDescription} ${(r.subcategories || []).join(" ")} ${(r.tags || []).join(" ")}`)) return [];
  return out;
}

/* Merge the library's duplicate records into one entry, so a tool filed
   under three categories is listed once. Same title = same tool. Same URL
   counts only when one title is the other plus edition words ("Fotor" /
   "Fotor Free Editor"): several products share a maker's home page
   (autodesk.com, avid.com). */
const EDITION_WORDS = new Set(["free", "editor", "by", "bandlab", "engine", "community", "basic", "app", "online", "assets"]);
function sameProduct(a, b) {
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (!long.startsWith(short)) return false;
  return long.slice(short.length).trim().split(" ").filter(Boolean).every(w => EDITION_WORDS.has(w));
}
function mergeEntries(records) {
  const groups = [];
  const byTitle = new Map();
  const byUrl = new Map();
  for (const r of records) {
    const t = norm(r.title);
    const u = urlKey(r.website);
    let g = byTitle.get(t);
    if (!g && u && byUrl.has(u)) {
      g = byUrl.get(u).find(x => x.titles.some(o => sameProduct(o, t)));
    }
    if (!g) { g = { records: [], titles: [] }; groups.push(g); }
    g.records.push(r);
    if (!g.titles.includes(t)) g.titles.push(t);
    byTitle.set(t, g);
    if (u) { const list = byUrl.get(u) || []; if (!list.includes(g)) list.push(g); byUrl.set(u, list); }
  }
  return groups.map(g => {
    const rs = g.records;
    const best = rs.slice().sort((a, b) => (b.shortDescription || "").length - (a.shortDescription || "").length)[0];
    const prices = [...new Set(rs.map(r => r.price).filter(p => p && p !== "Unknown"))];
    const plats = [];
    const declaredSets = rs.map(platformsOf);
    const desktop = declaredSets.some(s => s.some(p => p !== "Browser"));
    declaredSets.forEach(s => {
      if (desktop && s.length === 1 && s[0] === "Browser" && !WEB_CUE.test(rs.map(r => r.shortDescription).join(" "))) return;
      s.forEach(p => { if (!plats.includes(p)) plats.push(p); });
    });
    const verified = rs.map(r => r.verifiedOn).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d || "")).sort().pop() || "";
    return {
      title: best.title,
      website: (rs.find(r => r.website) || {}).website || "",
      description: best.shortDescription || "",
      prices,
      allFree: prices.length > 0 && prices.every(p => p === "Free"),
      anyFree: prices.includes("Free"),
      platforms: plats,
      openSource: rs.some(r => r.openSource === true),
      subcategories: [...new Set(rs.flatMap(r => r.subcategories || []))],
      verifiedOn: verified,
      records: rs
    };
  });
}
const priceLabel = e => e.prices.length ? e.prices.join(" / ") : "";
const byTitle = (a, b) => a.title.localeCompare(b.title, "en", { sensitivity: "base" });

function cardHtml(e) {
  const host = hostOf(e.website);
  const meta = [priceLabel(e)];
  if (e.platforms.some(p => p !== "Browser")) meta.push(e.platforms.join(", "));
  if (e.verifiedOn) meta.push(`Link checked ${e.verifiedOn}`);
  const img = host
    ? `<img src="https://www.google.com/s2/favicons?domain=${esc(host)}&amp;sz=128" data-chain="https://icons.duckduckgo.com/ip3/${esc(host)}.ico" alt="" loading="lazy" width="40" height="40">`
    : "";
  const name = e.website ? `<a href="${esc(e.website)}" target="_blank" rel="noopener">${esc(e.title)}</a>` : esc(e.title);
  return `<article class="seo-card" data-more>
      <div class="seo-card-head">${img}<div><h3>${name}</h3><p class="seo-meta">${esc(meta.filter(Boolean).join(" · "))}</p></div></div>
      <p>${esc(e.description)}</p>
    </article>`;
}

/* ------------------------------------------------- 1. category listings */
const SHOW_MORE_SCRIPT = `<script>(function(){var s=document.currentScript,w=s.previousElementSibling,b=w.querySelector("button"),g=w.previousElementSibling,c=g.querySelectorAll("[data-more]"),i;if(!c.length)return;for(i=0;i<c.length;i++)c[i].hidden=true;b.hidden=false;b.addEventListener("click",function(){for(i=0;i<c.length;i++)c[i].hidden=false;w.parentNode.removeChild(w);var a=c[0].querySelector("a");if(a)a.focus();});})();</script>`;

/* Index of the "</div>" that closes the <div> opening at `start`. */
function closingDiv(html, start) {
  const re = /<div\b|<\/div>/g;
  re.lastIndex = start;
  let depth = 0, m;
  while ((m = re.exec(html))) {
    depth += m[0] === "</div>" ? -1 : 1;
    if (depth === 0) return m.index;
  }
  return -1;
}

const TOTAL = fmt(ALL.length);
const categoryStats = [];
const categoryDirs = readdirSync(join(SITE, "categories"), { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort();

for (const slug of categoryDirs) {
  const rel = `categories/${slug}/index.html`;
  let html = read(rel);
  const m = html.match(/class="cta" href="\/\?category=([^"#&]+)/);
  if (!m) { console.warn(`build-discovery: no category link in ${rel}, skipped`); continue; }
  const label = decodeURIComponent(m[1]);
  const appCount = ALL.filter(r => (r.categories || []).includes(label)).length;
  const members = mergeEntries(RECORDS.filter(r => (r.categories || []).includes(label)));

  const gStart = html.indexOf('<div class="seo-grid">');
  const gEnd = gStart < 0 ? -1 : closingDiv(html, gStart);
  if (gStart < 0 || gEnd < 0) { console.warn(`build-discovery: no grid in ${rel}, skipped`); continue; }
  const inner = html.slice(gStart + '<div class="seo-grid">'.length, gEnd);
  const cards = inner.match(/<article class="seo-card"[\s\S]*?<\/article>/g) || [];
  const pinned = cards.filter(c => !/^<article class="seo-card" data-more/.test(c));
  const pinnedIds = [];
  for (const c of pinned) {
    const a = c.match(/<h3>(?:<a href="([^"]*)"[^>]*>)?([^<]*)/);
    if (a) pinnedIds.push({ t: norm(unesc(a[2])), u: a[1] ? urlKey(unesc(a[1])) : "" });
  }
  const isPinned = e => pinnedIds.some(p => p.t === norm(e.title) || (p.u && p.u === urlKey(e.website) && sameProduct(p.t, norm(e.title))));
  const extras = members.filter(e => !isPinned(e)).sort(byTitle);
  const total = pinned.length + extras.length;

  let grid = '<div class="seo-grid">' + [...pinned, ...extras.map(cardHtml)].join("\n") + "</div>";
  let after = "";
  if (extras.length) {
    after = `<!-- cv:more --><div class="seo-more-wrap"><button class="secondary seo-more" type="button" hidden>Show all ${fmt(total)} resources</button></div>${SHOW_MORE_SCRIPT}<!-- /cv:more -->`;
  }
  const tail = html.slice(gEnd + "</div>".length).replace(/^<!-- cv:more -->[\s\S]*?<!-- \/cv:more -->/, "");
  html = html.slice(0, gStart) + grid + after + tail;

  html = html
    .replace(/<p>These are a sample of the resources in this section\. Open the full Vault for filters, pricing and platform options\.<\/p>/,
      "<p>Every resource in this category, starting with a hand-picked selection. Open the full Vault to filter by price and platform, sort and save.</p>")
    .replace(/(<p class="eyebrow">)[\d,]+( curated resources<\/p>)/, `$1${fmt(appCount)}$2`)
    .replace(/(Browse all )[\d,]+( in the Vault)/, `$1${fmt(appCount)}$2`)
    .replace(/(Search all )[\d,]+( resources)/g, `$1${TOTAL}$2`)
    .replace(/(Browse )[\d,]+( curated )/g, `$1${fmt(appCount)}$2`)
    .replace(/("numberOfItems":)\d+/, `$1${appCount}`);

  categoryStats.push({ slug, label, appCount, listed: total, url: `${ORIGIN}/categories/${slug}/`, title: unesc((html.match(/<h1>([^<]*)<\/h1>/) || [])[1] || label) });
  write(rel, html);
}

/* Guides keep their curated samples; only the library total is refreshed. */
const guideDirs = readdirSync(join(SITE, "guides"), { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort();
const topicSlugs = new Set(TOPICS.map(t => t.slug));
for (const slug of guideDirs) {
  if (topicSlugs.has(slug)) continue;
  const rel = `guides/${slug}/index.html`;
  write(rel, read(rel).replace(/(Search all )[\d,]+( resources)/g, `$1${TOTAL}$2`));
}

/* ----------------------------------------------------- 2. topic pages */
const TEMPLATE = read("guides/free-creative-tools/index.html");
const HEAD_SHARED = TEMPLATE.slice(TEMPLATE.indexOf('<link rel="icon"'), TEMPLATE.indexOf('<link rel="stylesheet" href="/css/seo.css">'));
const BODY_TOP = TEMPLATE.slice(TEMPLATE.indexOf("<body>"), TEMPLATE.indexOf('<main id="main">')).replace(/ aria-current="page"/g, "");
const FOOTER = TEMPLATE.slice(TEMPLATE.indexOf("<footer"), TEMPLATE.indexOf("</footer>") + "</footer>".length).replace(/ aria-current="page"/g, "");

const topicStats = [];
const categoryTitle = slug => (categoryStats.find(c => c.slug === slug) || {}).label || slug;
const guideTitle = slug => {
  if (topicSlugs.has(slug)) return TOPICS.find(t => t.slug === slug).kicker;
  const p = join(SITE, "guides", slug, "index.html");
  return existsSync(p) ? unesc((readFileSync(p, "utf8").match(/<h1>([^<]*)<\/h1>/) || [])[1] || slug) : slug;
};

const poolCache = new Map();
function POOL_CACHE(pool) {
  const key = pool.length + ":" + (pool[0] || {}).id + ":" + (pool[pool.length - 1] || {}).id;
  if (!poolCache.has(key)) poolCache.set(key, mergeEntries(pool));
  return poolCache.get(key);
}

function buildTopic(t) {
  /* Merge across the whole pool first, so an entry picks up the platforms
     and prices of duplicates filed elsewhere, then keep the ones that match. */
  const pool = RECORDS.filter(r => !t.exclude.includes(r.title) && (!t.base || t.base(r)));
  const entries = POOL_CACHE(pool)
    .filter(e => e.records.some(r => t.groups.some(g => g.match(r))))
    .filter(e => !t.exclude.includes(e.title))
    .filter(e => !t.requireFree || e.anyFree);
  const groups = t.groups.map(g => ({ ...g, entries: [] }));
  for (const e of entries.sort(byTitle)) {
    const g = groups.find(g => e.records.some(r => g.match(r)));
    if (g) g.entries.push(e);
  }
  const used = groups.filter(g => g.entries.length);
  const count = used.reduce((n, g) => n + g.entries.length, 0);
  return { groups: used, count };
}

function topicRow(t, e) {
  const host = hostOf(e.website);
  const img = host ? `<img src="https://www.google.com/s2/favicons?domain=${esc(host)}&amp;sz=128" data-chain="https://icons.duckduckgo.com/ip3/${esc(host)}.ico" alt="" loading="lazy" width="28" height="28">` : "";
  const link = e.website ? `<a href="${esc(e.website)}" target="_blank" rel="noopener">${esc(e.title)}</a>` : esc(e.title);
  const flags = [];
  if (e.openSource) flags.push("Open source");
  if (e.verifiedOn) flags.push(`Link checked ${e.verifiedOn}`);
  const name = `<th scope="row"><span class="topic-name">${img}${link}</span>${flags.map(f => `<span class="topic-flag">${esc(f)}</span>`).join("")}</th>`;
  if (t.columns === "grant") {
    const focus = e.subcategories.filter(s => !/^(Canada|Grants?)$/i.test(s)).slice(0, 2).join(", ");
    return `<tr>${name}<td data-label="Focus">${esc(focus || "—")}</td><td data-label="What it covers">${esc(e.description)}</td></tr>`;
  }
  const plats = e.platforms.length ? e.platforms.join(", ") : "Not listed";
  return `<tr>${name}<td data-label="What it is">${esc(e.description)}</td><td data-label="Pricing">${esc(priceLabel(e))}</td><td data-label="Platforms">${esc(plats)}</td></tr>`;
}

function topicItem(t, e) {
  if (t.itemType === "none" || !e.website) return { "@type": "ListItem", name: e.title, url: e.website || undefined };
  if (t.itemType === "WebSite") {
    const item = { "@type": "WebSite", name: e.title, url: e.website, description: e.description || undefined };
    if (e.allFree) item.isAccessibleForFree = true;
    return { "@type": "ListItem", item };
  }
  const item = { "@type": "SoftwareApplication", name: e.title, url: e.website, description: e.description || undefined };
  if (t.appCategory) item.applicationCategory = t.appCategory;
  if (e.platforms.length) item.operatingSystem = e.platforms.join(", ");
  if (e.allFree) item.offers = { "@type": "Offer", price: "0", priceCurrency: "USD" };
  return { "@type": "ListItem", item };
}

function renderTopic(t, built, date) {
  const url = `${ORIGIN}/guides/${t.slug}/`;
  const noun = t.columns === "grant" ? "funders and programs" : (t.itemType === "WebSite" ? "free sources" : "free tools");
  let pos = 0;
  const items = [];
  built.groups.forEach(g => g.entries.forEach(e => { const li = topicItem(t, e); li.position = ++pos; items.push(li); }));
  const ld = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "CollectionPage", "@id": `${url}#page`, url, name: t.h1, description: t.description, inLanguage: "en",
        isPartOf: { "@id": WEBSITE_ID }, publisher: { "@id": ORG_ID }, creator: { "@id": ELLIS["@id"] },
        dateModified: date, breadcrumb: { "@id": `${url}#breadcrumb` }, mainEntity: { "@id": `${url}#list` } },
      { "@type": "BreadcrumbList", "@id": `${url}#breadcrumb`, itemListElement: [
        { "@type": "ListItem", position: 1, name: "The Creative Vault", item: `${ORIGIN}/` },
        { "@type": "ListItem", position: 2, name: "Explore", item: `${ORIGIN}/explore/` },
        { "@type": "ListItem", position: 3, name: t.kicker, item: url } ] },
      { "@type": "ItemList", "@id": `${url}#list`, name: t.h1, numberOfItems: built.count, itemListOrder: "https://schema.org/ItemListUnordered", itemListElement: items },
      ELLIS
    ]
  };
  const head = (t.columns === "grant")
    ? `<thead><tr><th scope="col">Funder or program</th><th scope="col">Focus</th><th scope="col">What it covers</th></tr></thead>`
    : `<thead><tr><th scope="col">Name</th><th scope="col">What it is</th><th scope="col">Pricing</th><th scope="col">Platforms</th></tr></thead>`;
  const jump = built.groups.map(g => `<a href="#${g.id}">${esc(g.h2)} <span>${g.entries.length}</span></a>`).join("");
  const sections = built.groups.map(g => `<section class="seo-shell seo-section topic-group" id="${g.id}" aria-labelledby="${g.id}-title"><div class="section-heading"><div><h2 id="${g.id}-title">${esc(g.h2)}</h2></div><p>${esc(g.blurb)} ${g.entries.length} listed.</p></div>
<div class="topic-table-wrap"><table class="topic-table">${head}<tbody>
${g.entries.map(e => topicRow(t, e)).join("\n")}
</tbody></table></div></section>`).join("\n");
  const relCats = t.relatedCategories.map(s => `<a href="/categories/${s}/">${esc(categoryTitle(s))}</a>`);
  const relGuides = [...t.relatedGuides, ...TOPICS.filter(o => o.slug !== t.slug && !t.relatedGuides.includes(o.slug)).map(o => o.slug)]
    .map(s => `<a href="/guides/${s}/">${esc(guideTitle(s))}</a>`);
  const title = `${t.title} | The Creative Vault`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0">
<title>${esc(title)}</title>
<meta name="description" content="${esc(t.description)}">
<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website"><meta property="og:site_name" content="The Creative Vault"><meta property="og:url" content="${url}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(t.description)}"><meta property="og:image" content="${ORIGIN}/images/og-cover.png">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(t.description)}"><meta name="twitter:image" content="${ORIGIN}/images/og-cover.png">
<meta name="generator" content="tools/build-discovery.mjs — edit tools/topics.mjs, not this file">
${HEAD_SHARED}<link rel="stylesheet" href="/css/seo.css">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>
  <script src="/js/logos.js" defer></script>
</head>
${BODY_TOP}<main id="main">
<section class="seo-hero seo-shell"><nav class="breadcrumbs" aria-label="Breadcrumb"><a href="/">Home</a><span>/</span><a href="/explore/#guides">Guides</a><span>/</span><span>${esc(t.kicker)}</span></nav>
<p class="eyebrow">${fmt(built.count)} ${noun} · Updated <time datetime="${date}">${longDate(date)}</time></p><h1>${esc(t.h1)}</h1><p class="lede">${esc(t.lede)}</p>
<div class="hero-actions"><a class="cta" href="${esc(t.cta.href)}">${esc(t.cta.label)}</a><a class="secondary" href="/">Search all ${TOTAL} resources</a></div>
<nav class="link-cloud topic-jump" aria-label="On this page">${jump}</nav></section>
<section class="seo-shell seo-info topic-intro"><h2>Before you choose</h2>${t.intro.map(p => `<p>${esc(p)}</p>`).join("")}</section>
${sections}
<section class="seo-shell seo-section related"><div class="section-heading"><div><h2>Related lists and categories</h2></div></div><div class="link-cloud">${[...relGuides, ...relCats].join("")}</div></section>
<section class="seo-shell seo-info topic-notes"><h2>How this list is built</h2><p>This page is generated from The Creative Vault's resource database every time the library is updated, so it always matches the records in the full Vault. Entries are grouped by what they do and sorted alphabetically within each group; the order is not a ranking. Pricing models and platforms are as recorded in the database and can change, so confirm them on each provider's site.</p><p>The Creative Vault is curated by <a href="https://www.ellisricketts.com/">Ellis Ricketts</a>. Know something that belongs here? <a href="/#submit">Suggest a resource</a>.</p></section>
</main>
${FOOTER}
</body></html>
`;
}

for (const t of TOPICS) {
  const built = buildTopic(t);
  const rel = `guides/${t.slug}/index.html`;
  if (PREVIEW) {
    console.log(`\n== ${t.slug}: ${built.count}`);
    built.groups.forEach(g => console.log(`  [${g.id}] ` + g.entries.map(e => `${e.title} (${priceLabel(e)}; ${e.platforms.join("/") || "-"})`).join(" | ")));
  }
  if (built.count < MIN_ITEMS) {
    console.warn(`build-discovery: topic ${t.slug} has ${built.count} entries (< ${MIN_ITEMS}) — not published.`);
    continue;
  }
  /* lastmod = the day the page's content last changed, not the build day. */
  const probe = renderTopic(t, built, "0000-00-00");
  const hash = createHash("sha256").update(probe).digest("hex").slice(0, 16);
  const full = join(SITE, rel);
  let date = TODAY;
  if (existsSync(full)) {
    const old = readFileSync(full, "utf8");
    const oldHash = (old.match(/<!-- cv:hash=([a-f0-9]+) date=(\d{4}-\d{2}-\d{2}) -->/) || []);
    if (oldHash[1] === hash) date = oldHash[2];
  }
  const html = renderTopic(t, built, date).replace("<!DOCTYPE html>\n", `<!DOCTYPE html>\n<!-- cv:hash=${hash} date=${date} -->\n`);
  write(rel, html);
  topicStats.push({ ...t, count: built.count, date, url: `${ORIGIN}/guides/${t.slug}/`, groupsBuilt: built.groups });
}

/* ------------------------------------------- 3. links into topic pages */
const topicLinks = topicStats.map(t => `<a href="/guides/${t.slug}/">${esc(t.kicker)}</a>`).join("");

{ // Explore page: a section of topic cards before "Prefer to search?"
  const rel = "explore/index.html";
  let html = read(rel);
  const cards = topicStats.map(t => `<a class="explore-card guide-card" href="/guides/${t.slug}/"><span class="explore-kicker">Quick list · ${fmt(t.count)}</span><h2>${esc(t.kicker)}</h2><p>${esc(t.lede)}</p><span class="explore-arrow">Open list →</span></a>`).join("");
  const inner = `<section class="seo-shell seo-section" id="quick-lists"><div class="section-heading"><div><h2>Quick lists</h2></div><p>Answers to the questions creatives ask most, built from every matching record in the Vault and compared side by side.</p></div><div class="explore-grid guide-grid">${cards}</div></section>`;
  const next = between(html, "cv:topics", "/cv:topics", inner)
    ?? html.replace('<section class="seo-shell seo-info">', `<!-- cv:topics -->${inner}<!-- /cv:topics -->\n<section class="seo-shell seo-info">`);
  write(rel, next);
}

{ // Homepage: topic links join the guides grid.
  const rel = "index.html";
  let html = read(rel);
  const inner = "\n" + topicStats.map(t => `      <a href="/guides/${t.slug}/"><span>${esc(t.kicker)}</span><svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></a>`).join("\n") + "\n      ";
  const anchor = '<a href="/categories/grants/"><span>Artist Grants &amp; Funding</span><svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></a>';
  html = between(html, "cv:topics", "/cv:topics", inner)
    ?? html.replace(anchor, `${anchor}\n      <!-- cv:topics -->${inner}<!-- /cv:topics -->`);

  /* 4. Entity graph: Organization with founder → Ellis's canonical @id. */
  html = html.replace(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/, (whole, json) => {
    const data = JSON.parse(json);
    const graph = data["@graph"].filter(n => n["@id"] !== `${ORIGIN}/#ellis` && n["@id"] !== ORG_ID && n["@id"] !== ELLIS["@id"]);
    const site = graph.find(n => n["@type"] === "WebSite");
    if (site) site.publisher = { "@id": ORG_ID };
    const page = graph.find(n => n["@type"] === "CollectionPage");
    if (page) { page.creator = { "@id": ELLIS["@id"] }; page.publisher = { "@id": ORG_ID }; }
    graph.splice(1, 0,
      { "@type": "Organization", "@id": ORG_ID, name: "The Creative Vault", url: `${ORIGIN}/`,
        logo: { "@type": "ImageObject", url: `${ORIGIN}/images/logos/cv-main-logo.png` },
        description: site ? site.description : undefined, email: "ellisricketts3d@gmail.com", founder: { "@id": ELLIS["@id"] } },
      ELLIS);
    data["@graph"] = graph;
    const pretty = JSON.stringify(data, null, 2).split("\n").map(l => "  " + l).join("\n");
    return `<script type="application/ld+json">\n${pretty}\n  </script>`;
  });
  write(rel, html);
}

for (const c of categoryStats) { // related topic links on category pages
  const rel = `categories/${c.slug}/index.html`;
  let html = read(rel);
  const rel2 = topicStats.filter(t => t.relatedCategories.includes(c.slug));
  const inner = rel2.length
    ? `<section class="seo-shell seo-section related"><div class="section-heading"><div><h2>Quick lists</h2></div></div><div class="link-cloud">${rel2.map(t => `<a href="/guides/${t.slug}/">${esc(t.kicker)}</a>`).join("")}</div></section>`
    : "";
  html = between(html, "cv:topics", "/cv:topics", inner)
    ?? html.replace('<section class="seo-shell seo-section related">', `<!-- cv:topics -->${inner}<!-- /cv:topics -->\n<section class="seo-shell seo-section related">`);
  if (c.slug === "learning") {
    const ru = `<p class="seo-note">Looking for structured study rather than individual resources? <a href="${RU_URL}">Ricketts University</a> is an online, non-accredited school of arts founded by Ellis Ricketts, who curates The Creative Vault, with courses and a community for artists building a professional practice.</p>`;
    html = between(html, "cv:ru", "/cv:ru", ru)
      ?? html.replace(/(<section class="seo-shell seo-info"><h2>About this collection<\/h2><p>[\s\S]*?<\/p>)/, `$1<!-- cv:ru -->${ru}<!-- /cv:ru -->`);
  }
  write(rel, html);
}

/* --------------------------------------------------------- 5. sitemap */
function gitDate(rel) {
  try { return execFileSync("git", ["log", "-1", "--format=%cs", "--", rel], { cwd: SITE, encoding: "utf8" }).trim(); }
  catch { return ""; }
}
{
  const rel = "sitemap.xml";
  let xml = read(rel);
  const fileFor = loc => {
    const p = loc.replace(ORIGIN, "").replace(/^\//, "");
    return (p === "" ? "" : p) + "index.html";
  };
  xml = xml.replace(/<url>\s*<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/g, (m, loc, lm) => {
    const topic = topicStats.find(t => t.url === loc);
    const nextLm = topic ? topic.date : (changed.has(fileFor(loc)) ? TODAY : lm);
    return m.replace(`<lastmod>${lm}</lastmod>`, `<lastmod>${nextLm}</lastmod>`);
  });
  /* Static pages listed without a lastmod (the comparisons) get the date of
     their last commit. The Weekly Drip page is left without one: its content
     comes from data/weekly-drip.json, refreshed weekly by a GitHub Action
     that does not rebuild the sitemap, so any fixed date would be wrong. */
  xml = xml.replace(/<url><loc>([^<]+)<\/loc><changefreq>/g, (m, loc) => {
    if (/\/weekly-drip\/$/.test(loc)) return m;
    const file = fileFor(loc);
    const date = changed.has(file) ? TODAY : gitDate(file);
    return date ? `<url><loc>${loc}</loc><lastmod>${date}</lastmod><changefreq>` : m;
  });
  const missing = topicStats.filter(t => !xml.includes(`<loc>${t.url}</loc>`));
  if (missing.length) {
    const block = missing.map(t => `  <url>\n    <loc>${t.url}</loc>\n    <lastmod>${t.date}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.80</priority>\n  </url>\n`).join("");
    xml = xml.replace("</urlset>", block + "</urlset>");
  }
  write(rel, xml);
}

/* -------------------------------------------------------- 5b. llms.txt */
{
  const LAST_CHANGED = [...read("sitemap.xml").matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map(m => m[1]).sort().pop() || TODAY;
  const pageInfo = rel => {
    const html = read(rel);
    return {
      title: unesc((html.match(/<h1>([^<]*)<\/h1>/) || [])[1] || ""),
      description: unesc((html.match(/<meta name="description" content="([^"]*)"/) || [])[1] || "")
    };
  };
  const guides = guideDirs.filter(s => !topicSlugs.has(s)).map(s => ({ slug: s, ...pageInfo(`guides/${s}/index.html`) }));
  const comps = readdirSync(join(SITE, "comparisons"), { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort()
    .map(s => ({ slug: s, ...pageInfo(`comparisons/${s}/index.html`) }));
  const cats = categoryStats.slice().sort((a, b) => b.appCount - a.appCount);
  const lines = [
    "# The Creative Vault",
    "",
    `> A hand-curated directory of ${TOTAL} creative resources — software, assets, marketplaces, grants, learning and AI tools — for artists, designers, photographers, filmmakers, musicians and game developers. Curated by Ellis Ricketts (https://www.ellisricketts.com/). Each record lists a pricing model (free, freemium, paid or subscription), platforms and categories, and links to the provider's own site.`,
    "",
    `Generated from the site's resource database; content last changed ${LAST_CHANGED}. Pricing, licences and availability change; the provider's own site is authoritative.`,
    "",
    "## Quick lists (every matching record, compared side by side)",
    "",
    ...topicStats.map(t => `- [${t.h1}](${t.url}): ${t.count} entries. ${t.description}`),
    "",
    "## Categories (every record in the category is listed on the page)",
    "",
    ...cats.map(c => `- [${c.title}](${c.url}): ${fmt(c.appCount)} resources`),
    "",
    "## Guides",
    "",
    ...guides.map(g => `- [${g.title}](${ORIGIN}/guides/${g.slug}/): ${g.description}`),
    "",
    "## Comparisons",
    "",
    `- [All comparisons](${ORIGIN}/comparisons/)`,
    ...comps.map(c => `- [${c.title}](${ORIGIN}/comparisons/${c.slug}/): ${c.description}`),
    "",
    "## More",
    "",
    `- [Search the full library](${ORIGIN}/): filter by category, price and platform; e.g. ${ORIGIN}/?q=blender or ${ORIGIN}/?price=Free`,
    `- [Explore](${ORIGIN}/explore/): every category, guide and quick list`,
    `- [Weekly Drip](${ORIGIN}/weekly-drip/): a weekly selection of creative videos`,
    `- [Ellis Ricketts](https://www.ellisricketts.com/): the curator`,
    `- [Ricketts University](${RU_URL}): online, non-accredited school of arts founded by Ellis Ricketts`,
    ""
  ];
  write("llms.txt", lines.join("\n"));
}

/* ------------------------------------------------------------- report */
const listed = new Set();
for (const c of categoryStats) listed.add(c.slug);
console.log(`build-discovery: ${categoryStats.length} category pages (${categoryStats.reduce((n, c) => n + c.listed, 0)} cards), ${topicStats.length} topic pages (${topicStats.map(t => `${t.slug}=${t.count}`).join(", ")}), ${ALL.length - RECORDS.length} placeholder record(s) withheld → ${changed.size} file(s) ${PREVIEW ? "would change" : "updated"}`);
