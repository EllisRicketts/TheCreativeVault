# AI discovery upgrade: report (2026-12-12)

Branch `seo/ai-discovery-2026-12`, commit 41ec6ac. Nothing was deployed. The shared spec lives at `E:\Claude Projects\ai-discovery-2026\ENTITY-SPEC.md`.

## Key finding
Most resources were not in the HTML that crawlers receive. Each category page shipped at most 24 sample cards. Everything else existed only in the ~3 MB data script that the homepage renders with JavaScript.

All 52 live sitemap URLs were fetched with curl (OAI-SearchBot user agent). A record counts as crawlable when both its name and its official link appear in the raw HTML.

| | Records in raw HTML | Share of 2,268 |
|---|---|---|
| Live site (before) | 497 | 22% |
| This branch (after) | 2,020 | 89% |

The remaining ~248 records sit only under labels that have no page, mostly "Creative Essentials" (186).

## Data audit
- 2,268 records.
- Fields: name, description, URL, pricing model (Free 1,080 · Freemium 603 · Paid 345 · Subscription 220), platforms, category, tags, open-source flag (102 true).
- Gaps:
  - There is no real last-verified date: `verified` defaults to true and `lastReviewed` is filler.
  - There is no per-item licence (mostly boilerplate) and no audience field.

## What changed
- **Crawlable categories:** `site/tools/build-discovery.mjs` (part of `npm run compile`) renders every record of all 18 categories into static HTML, 1,949 cards in total.
  - The curated cards come first; the rest fold behind "Show all N" for JS users.
  - Without JS, everything is visible. A bug where that button did nothing without JS was found and fixed.
- **8 topic guides** under `/guides/`, each with an intro, comparison tables and ItemList JSON-LD (SoftwareApplication; price 0 only when every record says Free):
  - free graphic design software (20)
  - free 3D modeling software (16)
  - free music production software (11)
  - free fonts (14)
  - free game engines (34)
  - free textures and game assets (15)
  - free stock photos (22)
  - grants for Canadian artists (76)
- **Guides not built:**
  - free video editors: only 7 records, under the minimum of 8
  - best AI tools for artists: overlaps the existing guide
  - filmmakers: too little data
- **Entity:** Organization `#organization`, founder → `https://www.ellisricketts.com/#person`. WebSite publisher → organization. The site-local `#ellis` id was removed.
- **Cross-site:** a Ricketts University note on `/categories/learning/`. The "Curated by Ellis Ricketts" credit was kept.
- **Discovery:**
  - a generated `llms.txt`
  - sitemap grows from 52 to 60 URLs, with lastmod
  - IndexNow key file + `tools/indexnow.mjs` (not run)
- **Freshness:**
  - Records can now carry an optional `verifiedOn` date, shown on the card as "Link checked".
  - `tools/check-links.mjs` was tested on a 20-URL sample: 14 ok, 3 redirected, 2 blocked (403), 1 DNS failure (color.io).

Files: `build-discovery.mjs`, `topics.mjs`, `check-links.mjs`, `indexnow.mjs`, `compile-database.js`, `schema.js`, `app.js`, `seo-resource-details.js`, `seo.css`, `index.html`, `sitemap.xml`, `llms.txt`, all category pages, `qa/a11y.mjs`.

Unchanged:
- robots.txt.
- The homepage library is still client-rendered; the static coverage comes from the category and guide pages.
- No facts were added beyond the data.

## Verification
- Compile passes; a second run changes 0 files (idempotent).
- All 59 JSON-LD blocks parse.
- QA: `qa/interactions.mjs` 48/48; `qa/a11y.mjs` (axe) shows 0 violations across 11 routes in light and dark.
- Screenshots at 1440, 820 and 390 px.
- With JS off, all 383 Game Dev cards show.

## Domain
thecreativevault.ca has no DNS (NXDOMAIN). It's documented in README.md and nothing was built for it.

## Owner questions
1. Delete the placeholder "Example Resource" record? It's live under Audio.
2. Fix desktop apps recorded as "Browser" (68 of 132 topic rows show "Not listed") and the 40 `"true"` platform values?
3. Give "Creative Essentials" its own page, or re-file those 186 records into existing categories?
4. Build a "Grants for US artists" guide (82 records)?
5. Category counts include duplicates (3D / CAD says 50, but has 44 distinct cards). Keep that, or count distinct records?
6. After deploy: run `node tools/indexnow.mjs --submit` and submit the sitemap to Search Console and Bing.
7. thecreativevault.ca: renew it and 301 to .co, or let it lapse?
