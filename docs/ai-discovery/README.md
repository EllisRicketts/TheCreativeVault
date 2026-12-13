# AI search and SEO infrastructure — how it works

Added 2026-12-12 on branch `seo/ai-discovery-2026-12`. Shared rules for all of Ellis's sites:
`E:\Claude Projects\ai-discovery-2026\ENTITY-SPEC.md`.

The site is plain static HTML published from `site/` with **no build on Netlify**. Everything below
runs locally in `npm run compile` (from `site/`), and the output is committed.

```
npm run compile
  = node tools/compile-database.js   database/**/*.json → data/generated-resources.js (+ data/compile-meta.json)
  && node tools/stamp-counts.mjs     real counts into every data-stamp element
  && node tools/build-discovery.mjs  static listings, topic pages, links, entity JSON-LD, sitemap, llms.txt
```

All three steps are idempotent: running compile twice changes nothing the second time.

## What crawlers receive

Most AI and search crawlers do not run JavaScript. The homepage library is still rendered in the
browser from `data/generated-resources.js`, so the crawlable copy of the library lives on:

| Page | What is in the raw HTML |
|---|---|
| `/categories/<slug>/` (18) | **Every** record of the category: the original hand-picked cards first (kept byte-for-byte), then all others A–Z as the same card markup with `data-more`. An inline script folds the `data-more` cards behind a "Show all N resources" button for JS visitors, so their first screen is unchanged. Without JS every card shows and the button stays hidden. |
| `/guides/<topic>/` (8 topic pages) | Every matching record in grouped comparison tables (name + official link, description, pricing model, platforms, open-source flag) + ItemList JSON-LD. |
| Older guides (10) | Their curated 24-card samples (unchanged). |
| Comparisons (20) | Unchanged. |

## Topic pages

Defined in `site/tools/topics.mjs`; rendered by `build-discovery.mjs` into `site/guides/<slug>/index.html`
(do not edit those files by hand — the `<meta name="generator">` says so).

- Membership is a **rule over the data**, so new records appear on the next compile.
- A topic is only written while it has **≥ 8 distinct entries** (`MIN_ITEMS`); thinner topics are skipped with a warning.
- Duplicate records (same title, or same URL where one title is the other plus edition words like
  "Free"/"Editor") are merged into one row. Conflicting prices are shown as recorded, e.g. "Free / Freemium".
- `Offers price "0"` is emitted only when **every** merged record says `Free`.
- Platforms: the compiler fills a missing platform list with `["Browser"]`; `data/compile-meta.json`
  records what the source actually declared, and static pages never repeat the guess. A lone "Browser"
  on a record whose text never mentions the web is shown as "Not listed".
- The visible "Updated" date and the sitemap `<lastmod>` are the date the page's rendered content
  last changed (content hash stored in an HTML comment), not the build date.

To add a topic: copy an entry in `topics.mjs`, write an honest intro (what the list is, how to choose,
licence caveats — no claims the data doesn't hold), run `npm run compile`, check the page.

## Structured data

- Homepage graph: `WebSite` (`#website`, publisher → `#organization`), `Organization`
  `https://www.thecreativevault.co/#organization` (founder → `https://www.ellisricketts.com/#person`),
  the Ellis `Person` reference node (name + url only, per the spec), `CollectionPage` (creator → Ellis,
  publisher → organization). The old site-local `#ellis` Person is gone.
- Category/guide pages: `WebPage`/`CollectionPage` + `BreadcrumbList` (pre-existing; `numberOfItems` refreshed).
- Topic pages: `CollectionPage` (dateModified, publisher, creator) + `BreadcrumbList` + `ItemList` of
  `SoftwareApplication` (tools), `WebSite` (libraries) or plain `ListItem` (grants).

## Freshness

- `node tools/check-links.mjs --sample=20` (or `--limit=N`, `--category="Music"`, no flag = all ~2,000 URLs,
  ~10 min). Polite: ≤6 requests in flight, never two at once to one host, HEAD then GET, 15 s timeout.
  Writes `docs/link-check/latest.{md,json}` (git-ignored). It never edits data.
- Optional record field `"verifiedOn": "YYYY-MM-DD"` — set by a person after checking a link. Shown as
  "Link checked <date>" on cards, topic tables and both detail dialogs. Never defaulted. (`lastReviewed`
  and `verified` are compiler filler and are not displayed.)

## llms.txt, sitemap, IndexNow

- `site/llms.txt` — generated from the data: topic lists, categories with counts, guides, comparisons,
  links to the curator and Ricketts University. Factual summary only; an optional supplement (no vendor
  documents using it).
- `site/sitemap.xml` — existing entries kept; new topic pages appended; `<lastmod>` updated when a page's
  file changes; comparisons get their last-commit date; Weekly Drip deliberately has none (its content is
  refreshed weekly by a GitHub Action that does not rebuild the sitemap).
- IndexNow key file `site/2be89692b9484b5e6862d19f56cb463b.txt`; `npm run indexnow` is a dry run,
  `node tools/indexnow.mjs --submit [--since=YYYY-MM-DD]` submits sitemap URLs **after a deploy**.
- `robots.txt` unchanged (allows all crawlers).

## Domains

`https://www.thecreativevault.co/` is the only live domain. `thecreativevault.ca` has no DNS (NXDOMAIN on
2026-12-12); nothing is built for it.
