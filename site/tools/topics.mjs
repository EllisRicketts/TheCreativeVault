/* ==========================================================================
   topics.mjs — the topic landing pages built by build-discovery.mjs.

   Each topic answers one common question ("free Photoshop alternatives",
   "grants for Canadian artists") with every matching record in the
   database. Membership is a rule over the data, not a hand-kept list, so a
   new record that fits shows up on the next `npm run compile`.

   Rules of the road (see docs/ai-discovery/README.md):
   - A topic exists only while it has at least MIN_ITEMS distinct entries.
     build-discovery.mjs refuses to write a thinner page.
   - Copy states what the list is and how to use it. It never claims a
     rating, a ranking, a price or a feature the data does not hold.
   - `groups` are tried in order; an entry lands in the first that matches.
   - `requireFree` keeps an entry only if at least one of its records is
     priced "Free". Offers price 0 is emitted only when every record agrees.
   ========================================================================== */

export const MIN_ITEMS = 8;

const has = (list, ...names) => (list || []).some(v => names.includes(v));
const hay = r => [r.title, r.shortDescription, ...(r.tags || []), ...(r.subcategories || [])].join(" ");
const notLearning = r => !has(r.categories, "Learning") && !/Education$/.test((r.subcategories || [])[0] || "");

export const TOPICS = [
  {
    slug: "free-graphic-design-software",
    h1: "Free graphic design software: Photoshop and Illustrator alternatives",
    title: "Free Graphic Design Software & Photoshop Alternatives",
    description: "Free image editors, painting apps and vector tools from The Creative Vault — Photoshop and Illustrator alternatives with pricing and platforms side by side.",
    kicker: "Free design software",
    lede: "Every free image editor, painting app and vector tool in The Creative Vault, side by side. Use it when you need Photoshop- or Illustrator-style work done without a subscription.",
    intro: [
      "The list below comes straight from the Vault's records: each entry is marked free in our database, and the table shows the pricing model and the platforms the record lists. Where a tool appears in more than one part of the library, it is shown once.",
      "Free does not always mean the same thing. Some of these are open-source projects you can use for anything; others are free tiers of a commercial product. Before you build client work on one, check its licence and export limits on the maker's own site."
    ],
    appCategory: "DesignApplication",
    itemType: "SoftwareApplication",
    requireFree: true,
    cta: { href: "/?category=Digital%20Art&price=Free#resources", label: "Filter free Digital Art tools in the Vault" },
    relatedCategories: ["digital-art", "photo"],
    relatedGuides: ["graphic-design-resources", "free-creative-tools"],
    exclude: ["Adobe Camera Raw"],
    groups: [
      { id: "raster", h2: "Image editors (Photoshop alternatives)",
        blurb: "Layer-based editors for photos, compositing and raster graphics.",
        match: r => notLearning(r) && has(r.subcategories, "Photo Editing", "Photo Editor", "Raster Graphics") },
      { id: "paint", h2: "Painting and drawing apps",
        blurb: "Brush-first apps for illustration, comics and concept art.",
        match: r => notLearning(r) && has(r.subcategories, "Drawing & Painting", "Painting", "Collaborative Drawing") },
      { id: "vector", h2: "Vector, layout and UI tools (Illustrator alternatives)",
        blurb: "Tools for logos, icons, SVG, diagrams and interface design.",
        match: r => notLearning(r) && (has(r.subcategories, "Vector Design", "Vector Drawing") || /^(Lunacy|Penpot)$/.test(r.title)) }
    ]
  },

  {
    slug: "free-3d-modeling-software",
    h1: "Free 3D modeling software and 3D tools",
    title: "Free 3D Modeling Software, CAD & 3D Printing Tools",
    description: "Free 3D modeling, sculpting, CAD, photogrammetry and 3D printing software from The Creative Vault, with platforms and open-source status side by side.",
    kicker: "Free 3D software",
    lede: "Free software for modeling, sculpting, CAD, scanning and preparing 3D prints, gathered from every corner of The Creative Vault.",
    intro: [
      "Each entry is marked free in the Vault's records. The table lists the platforms each record declares and flags open-source projects where the data says so. A tool that appears in several categories is listed once.",
      "If you are starting out, pick one general-purpose package and learn it well before collecting specialist tools; most of the specialist tools here import and export common formats such as OBJ, FBX, STL or glTF, but check each project's documentation for the formats you need."
    ],
    appCategory: "MultimediaApplication",
    itemType: "SoftwareApplication",
    requireFree: true,
    cta: { href: "/?category=3D%20%2F%20CAD&price=Free#resources", label: "Filter free 3D / CAD tools in the Vault" },
    relatedCategories: ["3d-cad", "3d-printing", "game-dev"],
    relatedGuides: ["3d-tools", "free-textures-and-game-assets"],
    exclude: ["Blender Extensions", "Unity Asset Preflight Auditor", "KiCad", "LaserGRBL"],
    groups: [
      { id: "model", h2: "Modeling, sculpting and animation",
        blurb: "General 3D suites and focused modeling tools.",
        match: r => notLearning(r) && (has(r.subcategories, "3D Modeling", "3D Software", "Sculpting", "Characters", "Animation") && (has(r.categories, "3D / CAD", "3D") ) || /^(Blockbench|ProBuilder)$/.test(r.title)) },
      { id: "cad", h2: "CAD and parametric design",
        blurb: "Precise, dimension-driven modeling for products, parts and architecture.",
        match: r => notLearning(r) && (has(r.subcategories, "CAD", "Visual Scripting", "BIM Automation")) },
      { id: "scan", h2: "Photogrammetry and mesh processing",
        blurb: "Turn photos into 3D, then clean and repair the meshes.",
        match: r => notLearning(r) && has(r.subcategories, "Photogrammetry", "Mesh Processing") },
      { id: "print", h2: "3D printing slicers",
        blurb: "Prepare models for FDM and resin printers.",
        match: r => has(r.categories, "3D Printing") && /slicer/i.test(hay(r)) }
    ]
  },

  {
    slug: "free-music-production-software",
    h1: "Free music production software",
    title: "Free Music Production Software: DAWs, Audio Editors & Synths",
    description: "Free DAWs, audio editors and instrument plugins from The Creative Vault, with platforms and open-source status listed side by side.",
    kicker: "Free music software",
    lede: "Free digital audio workstations, audio editors and instruments for recording, producing and mixing music without paying for a licence.",
    intro: [
      "Everything here is marked free in the Vault's records. Some are fully open source; others are the free edition or free tier of a commercial product, which can limit track counts, plugins or export options. The table shows what our records hold; confirm current limits on each maker's site.",
      "A free DAW plus a free audio editor covers most home-recording needs. Plugins and synths extend what the DAW can do, so check that a plugin's format (VST3, AU, CLAP or LV2) matches your DAW and operating system."
    ],
    appCategory: "MultimediaApplication",
    itemType: "SoftwareApplication",
    requireFree: true,
    cta: { href: "/?category=Audio&price=Free#resources", label: "Filter free Audio tools in the Vault" },
    relatedCategories: ["music", "audio"],
    relatedGuides: ["free-creative-tools"],
    exclude: ["Example Resource"],
    groups: [
      { id: "daw", h2: "DAWs (digital audio workstations)",
        blurb: "Record, arrange, produce and mix full songs.",
        match: r => notLearning(r) && (has(r.subcategories, "DAW", "Online DAW", "Music Production") || (has(r.subcategories, "Music & Audio") && /DAW|music production/i.test(hay(r)))) },
      { id: "edit", h2: "Audio editors",
        blurb: "Waveform editing, cleanup and simple recording.",
        match: r => notLearning(r) && has(r.subcategories, "Audio Editing") },
      { id: "inst", h2: "Synths and instruments",
        blurb: "Free instruments and modular environments.",
        match: r => notLearning(r) && has(r.subcategories, "Synth Plugin", "Modular Synth", "Plugins") }
    ]
  },

  {
    slug: "free-fonts",
    h1: "Where to find free fonts",
    title: "Free Fonts: Open-Source Font Libraries, Foundries & Font Tools",
    description: "Free font libraries, open-source type foundries and font tools listed in The Creative Vault, with notes on checking each font's licence.",
    kicker: "Free fonts",
    lede: "Free and open-source font libraries, independent foundries that give their typefaces away, and free tools for pairing and making fonts.",
    intro: [
      "Each source below is marked free in the Vault's records. A free font library is not the same as a free licence: libraries such as Google Fonts and many open-source foundries publish under the SIL Open Font License, while large directories mix licences and often include fonts that are free for personal use only.",
      "Before you use a font in a logo, product or client job, open the font's own page and read its licence. Keep a copy of it with your project files."
    ],
    appCategory: "DesignApplication",
    itemType: "WebSite",
    requireFree: true,
    cta: { href: "/?q=Fonts#resources", label: "Search fonts in the Vault" },
    relatedCategories: ["digital-art", "assets"],
    relatedGuides: ["font-typography-resources", "free-graphic-design-software"],
    exclude: ["Font Awesome Free", "Game UI Database", "Interface In Game", "Kenney UI Pack", "Lunacy", "Penpot"],
    groups: [
      { id: "libs", h2: "Free font libraries and open-source foundries",
        blurb: "Places to download typefaces.",
        match: r => has(r.subcategories, "Free Fonts", "Fonts", "Type Foundry") || (has(r.subcategories, "Game UI and Fonts") && /font (library|directory)|fonts?$/i.test(r.shortDescription)) },
      { id: "tools", h2: "Free font tools",
        blurb: "Pair typefaces, or build and convert your own.",
        match: r => has(r.subcategories, "Font Pairing") || /^(FontForge|BMFont|Hiero)$/.test(r.title) }
    ]
  },

  {
    slug: "free-game-engines",
    h1: "Free game engines and frameworks",
    title: "Free Game Engines & Game Frameworks",
    description: "Free game engines and code frameworks for 2D, 3D and browser games from The Creative Vault, with platforms and open-source status side by side.",
    kicker: "Free game engines",
    lede: "Every free game engine and framework in The Creative Vault's game-development library, from full editors to lightweight code-first frameworks.",
    intro: [
      "Each entry is marked free in our records; the table lists the platforms each record declares and flags open-source projects where the data says so. \"Free\" covers both open-source engines and commercial engines that are free to start with but take a royalty or fee past a revenue threshold, so read the current licence terms before you ship.",
      "Full engines give you an editor, scene tools and export pipelines. Frameworks give you code libraries and leave the tooling to you; they suit programmers and small or browser-based games."
    ],
    appCategory: "DeveloperApplication",
    itemType: "SoftwareApplication",
    requireFree: true,
    cta: { href: "/?category=Game%20Dev&price=Free#resources", label: "Filter free Game Dev resources in the Vault" },
    relatedCategories: ["game-dev"],
    relatedGuides: ["game-development-resources", "free-textures-and-game-assets"],
    exclude: [],
    groups: [
      { id: "frameworks", h2: "Code-first frameworks and libraries",
        blurb: "Libraries you drive from code, often for 2D or browser games.",
        match: r => has(r.subcategories, "Game Engine") && /framework|library|\.js$/i.test(r.title + " " + r.shortDescription) },
      { id: "engines", h2: "Game engines with editors",
        blurb: "Engines and game makers with their own editor.",
        match: r => has(r.subcategories, "Game Engine") }
    ]
  },

  {
    slug: "free-textures-and-game-assets",
    h1: "Free textures, materials and game assets",
    title: "Free Textures, PBR Materials & Game Assets",
    description: "Free texture, PBR material, HDRI and game-art libraries from The Creative Vault, for 3D artists and game developers.",
    kicker: "Free textures and assets",
    lede: "Free PBR materials, HDRIs, texture photography and ready-made game art for 3D scenes, renders and games.",
    intro: [
      "Each library is marked free in the Vault's records. Licences vary: some of these sources release everything into the public domain (CC0), while others ask for credit or restrict redistribution. Check the licence on each asset's page before you ship it in a game or sell it inside a template.",
      "For physically based rendering, look for packs that include roughness, normal and displacement maps, not only a colour image."
    ],
    appCategory: "",
    itemType: "WebSite",
    requireFree: true,
    cta: { href: "/?q=Textures#resources", label: "Search textures in the Vault" },
    relatedCategories: ["game-dev", "3d-cad", "assets"],
    relatedGuides: ["free-3d-modeling-software", "free-game-engines", "mockups-templates-assets"],
    exclude: ["Spriter's Resource"],
    groups: [
      { id: "tex", h2: "Textures, PBR materials and HDRIs",
        blurb: "Surfaces, materials and lighting for 3D work.",
        match: r => (has(r.subcategories, "Textures", "Brushes & Textures", "3D Assets") && /texture|pbr|material|hdri/i.test(r.shortDescription)) || (/^(ambientCG|Poly Haven)$/.test(r.title)) },
      { id: "game", h2: "Free game art and asset packs",
        blurb: "Sprites, tilesets, icons, models and sound for games.",
        match: r => has(r.subcategories, "Asset Store", "Game Assets") && has(r.categories, "Game Dev") },
      { id: "tools", h2: "Free material-making tools",
        blurb: "Build your own procedural materials.",
        match: r => /^(Material Maker|Quixel Mixer)$/.test(r.title) }
    ]
  },

  {
    slug: "free-stock-photos",
    h1: "Free stock photo sites",
    title: "Free Stock Photo Sites for Creative Projects",
    description: "Free stock photo and image libraries listed in The Creative Vault, including collections focused on representation, with notes on licences.",
    kicker: "Free stock photos",
    lede: "Free stock photography libraries for websites, mockups, social posts and client work, including collections made to show people stock sites often leave out.",
    intro: [
      "Each library is marked free in the Vault's records. Most free stock sites use their own licence rather than Creative Commons, and those licences usually exclude things like selling unaltered copies or implying that a pictured person endorses a product. Read the licence before using a photo commercially, and take extra care with recognisable people and brands.",
      "For historic and public-domain images, see the public domain guide linked below."
    ],
    appCategory: "",
    itemType: "WebSite",
    requireFree: true,
    cta: { href: "/?q=Stock%20Photography#resources", label: "Search stock photography in the Vault" },
    relatedCategories: ["photo", "assets"],
    relatedGuides: ["public-domain-resources", "photography-resources"],
    exclude: [],
    groups: [
      { id: "rep", h2: "Collections centred on representation",
        blurb: "Free libraries built to show people and communities stock sites under-represent.",
        match: r => has(r.subcategories, "Stock Photography", "Stock Images") && /featuring|people of color|black and brown|non-binary|disabled/i.test(r.shortDescription) },
      { id: "general", h2: "General free stock photo libraries",
        blurb: "Broad libraries of free photos, and some video and illustration.",
        match: r => has(r.subcategories, "Stock Photography", "Stock Images") }
    ]
  },

  {
    slug: "grants-for-canadian-artists",
    h1: "Grants and funding for Canadian artists",
    title: "Grants & Funding for Canadian Artists",
    description: "Canadian arts councils, funds, residencies and awards listed in The Creative Vault — national, provincial, territorial and municipal funders for visual artists, musicians, writers and filmmakers.",
    kicker: "Canadian arts funding",
    lede: "National, provincial, territorial and city arts funders, plus music, screen, writing and Indigenous programs, residencies and awards for artists in Canada.",
    intro: [
      "These are the Canadian funders and programs in the Vault's grants library, grouped by who they serve. Each links to the funder's own site, which is the only place to trust for current programs, eligibility, amounts and deadlines; programs open, close and change every intake.",
      "Most artists can apply to more than one level at once: a national council, their provincial or territorial council, and their city. Discipline-specific funds for music, screen and publishing sit alongside those."
    ],
    appCategory: "",
    itemType: "none",
    requireFree: false,
    cta: { href: "/?category=Grants&q=Canada#resources", label: "Search Canadian grants in the Vault" },
    relatedCategories: ["grants", "music", "video"],
    relatedGuides: [],
    exclude: [],
    base: r => has(r.categories, "Grants") && has(r.tags, "Canada"),
    columns: "grant",
    groups: [
      { id: "indigenous", h2: "Indigenous and Northern artists",
        blurb: "Programs for Indigenous creators and artists in the North.",
        match: r => /Indigenous|Northern/.test((r.subcategories || []).join(" ")) },
      { id: "prov", h2: "Provincial and territorial arts councils",
        blurb: "Your province or territory's main arts funder.",
        match: r => /Provincial|Territorial/.test((r.subcategories || []).join(" ")) },
      { id: "city", h2: "City and regional arts funding",
        blurb: "Municipal arts councils and regional funds.",
        match: r => /Municipal|Regional/.test((r.subcategories || []).join(" ")) },
      { id: "music", h2: "Music funding",
        blurb: "Recording, touring, marketing and songwriting support.",
        match: r => /Music/.test((r.subcategories || []).join(" ")) },
      { id: "screen", h2: "Film, screen and interactive media",
        blurb: "Film, documentary, TV, games and digital media funds.",
        match: r => /Film|Media|Documentary|Interactive|Game/.test((r.subcategories || []).join(" ")) },
      { id: "writing", h2: "Writing and publishing",
        blurb: "Support for writers, poets and publishers.",
        match: r => /Writing|Publishing|Poetry|Literary/.test((r.subcategories || []).join(" ")) },
      { id: "res", h2: "Residencies",
        blurb: "Time, space and programs at Canadian arts centres.",
        match: r => /Residenc/.test((r.subcategories || []).join(" ")) },
      { id: "awards", h2: "Awards and prizes",
        blurb: "Juried awards and prizes.",
        match: r => /Award|Prize/.test((r.subcategories || []).join(" ")) },
      { id: "other", h2: "National councils, foundations and other support",
        blurb: "Federal funders, foundations and artist-support organisations.",
        match: () => true }
    ]
  }
];
