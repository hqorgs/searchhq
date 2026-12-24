/**
 * Bespoke, theme-aware technical SVG architecture visualizations for every
 * SearchHQ feature page (`/features/{slug}`), plus compare and migrate pages.
 *
 * All SVGs use SearchHQ CSS custom properties (`var(--shq-color-*)`) so they
 * adapt seamlessly to light and dark mode with zero JavaScript overhead.
 */

export interface FeatureDiagramSpec {
  eyebrow: string
  title: string
  caption: string
  ariaLabel: string
  viewBox: string
  svgInner: string
}

const CARD = 'fill="var(--shq-color-surface)" stroke="var(--shq-color-line-strong)" stroke-width="1.2"'
const ACCENT_BOX = 'fill="var(--shq-color-accent-soft)" stroke="var(--shq-color-accent)" stroke-width="1.4"'
const SOLID_BOX = 'fill="#18181b" stroke="#3f3f46" stroke-width="1.2"'
const PANEL = 'fill="var(--shq-color-panel)" stroke="var(--shq-color-line)" stroke-width="1.2"'
const LINE = 'stroke="var(--shq-color-accent)" stroke-width="1.8" stroke-linecap="round"'
const MUTED_LINE = 'stroke="var(--shq-color-line-strong)" stroke-width="1.4" stroke-linecap="round"'
const MONO = 'font-family="var(--shq-font-mono)"'
const SANS = 'font-family="var(--shq-font-sans)"'

export const featureDiagrams: Record<string, FeatureDiagramSpec> = {
  // ── SEARCH (9) ──────────────────────────────────────────────────────────────
  'full-text-search': {
    eyebrow: 'Inverted index + Block-Max WAND',
    title: 'How full-text queries skip non-competitive posting blocks',
    caption: 'The FST locates matching term postings packed in 128-doc SIMD blocks; Block-Max WAND skips blocks whose upper score bound cannot enter the top results.',
    ariaLabel: 'Diagram showing FST term dictionary feeding bit-packed SIMD posting blocks with Block-Max WAND skipping low-scoring blocks',
    viewBox: '0 0 820 220',
    svgInner: `
      <rect x="16" y="34" width="166" height="152" rx="12" ${CARD}/>
      <text x="32" y="60" fill="var(--shq-color-accent-solid)" font-size="10.5" font-weight="600" ${MONO}>TERM DICTIONARY (FST)</text>
      <circle cx="52" cy="96" r="10" ${ACCENT_BOX}/><text x="48" y="100" fill="var(--shq-color-accent-soft-ink)" font-size="11" font-weight="600" ${MONO}>r</text>
      <line x1="62" y1="96" x2="88" y2="96" ${LINE}/>
      <circle cx="98" cy="96" r="10" ${ACCENT_BOX}/><text x="94" y="100" fill="var(--shq-color-accent-soft-ink)" font-size="11" font-weight="600" ${MONO}>u</text>
      <line x1="108" y1="96" x2="134" y2="96" ${LINE}/>
      <circle cx="144" cy="96" r="10" ${SOLID_BOX}/><text x="140" y="100" fill="#fff" font-size="11" font-weight="600" ${MONO}>n</text>
      <rect x="32" y="128" width="134" height="38" rx="8" ${PANEL}/>
      <text x="44" y="146" fill="var(--shq-color-fg)" font-size="11" font-weight="600" ${MONO}>"running"</text>
      <text x="44" y="160" fill="var(--shq-color-fg-muted)" font-size="10" ${MONO}>offset -&gt; postings</text>

      <path d="M182 110 L226 110" ${LINE} stroke-dasharray="4 3"/>

      <rect x="226" y="20" width="380" height="180" rx="12" ${CARD}/>
      <text x="244" y="46" fill="var(--shq-color-accent-solid)" font-size="10.5" font-weight="600" ${MONO}>BIT-PACKED 128-DOC SIMD POSTING BLOCKS</text>

      <rect x="244" y="64" width="104" height="72" rx="9" ${ACCENT_BOX}/>
      <text x="256" y="86" fill="var(--shq-color-accent-soft-ink)" font-size="11" font-weight="700" ${MONO}>Block A</text>
      <text x="256" y="104" fill="var(--shq-color-fg)" font-size="10.5" ${SANS}>max_score: high</text>
      <text x="256" y="122" fill="var(--shq-color-success)" font-size="10" font-weight="600" ${MONO}>SIMD DECODE</text>

      <rect x="364" y="64" width="104" height="72" rx="9" ${PANEL} stroke-dasharray="4 4"/>
      <text x="376" y="86" fill="var(--shq-color-fg-muted)" font-size="11" font-weight="600" ${MONO}>Block B</text>
      <text x="376" y="104" fill="var(--shq-color-fg-soft)" font-size="10.5" ${SANS}>max &lt; threshold</text>
      <text x="376" y="122" fill="var(--shq-color-fg-soft)" font-size="10" font-weight="600" ${MONO}>WAND SKIPPED</text>

      <rect x="484" y="64" width="104" height="72" rx="9" ${ACCENT_BOX}/>
      <text x="496" y="86" fill="var(--shq-color-accent-soft-ink)" font-size="11" font-weight="700" ${MONO}>Block C</text>
      <text x="496" y="104" fill="var(--shq-color-fg)" font-size="10.5" ${SANS}>max_score: high</text>
      <text x="496" y="122" fill="var(--shq-color-success)" font-size="10" font-weight="600" ${MONO}>SIMD DECODE</text>

      <path d="M296 146 Q416 186 536 146" fill="none" stroke="var(--shq-color-accent-solid)" stroke-width="1.8" stroke-dasharray="5 3"/>
      <text x="352" y="182" fill="var(--shq-color-fg-muted)" font-size="10.5" ${MONO}>early termination skips cold blocks</text>

      <path d="M606 110 L644 110" ${LINE}/>

      <rect x="644" y="34" width="160" height="152" rx="12" ${ACCENT_BOX}/>
      <text x="660" y="60" fill="var(--shq-color-accent-soft-ink)" font-size="10.5" font-weight="700" ${MONO}>RANKED HITS</text>
      <rect x="660" y="74" width="128" height="28" rx="6" ${CARD}/><text x="670" y="92" fill="var(--shq-color-fg)" font-size="11" ${MONO}>#1 Trail Runner</text>
      <rect x="660" y="110" width="128" height="28" rx="6" ${CARD}/><text x="670" y="128" fill="var(--shq-color-fg)" font-size="11" ${MONO}>#2 Road Runner</text>
      <rect x="660" y="146" width="128" height="26" rx="6" ${CARD}/><text x="670" y="163" fill="var(--shq-color-fg-muted)" font-size="10.5" ${MONO}>#3 Pace Shoe</text>
    `,
  },

  'typo-tolerance': {
    eyebrow: 'Levenshtein automaton on FST',
    title: 'Fuzzy edit-distance traversal directly over the dictionary',
    caption: 'Instead of generating candidate misspellings, a Levenshtein automaton walks the FST in lockstep and scores exact matches ahead of corrected ones.',
    ariaLabel: 'Diagram showing a Levenshtein automaton matching misspelled query runing to running inside the FST with exact matches ranked first',
    viewBox: '0 0 820 210',
    svgInner: `
      <rect x="16" y="40" width="168" height="130" rx="12" ${CARD}/>
      <text x="32" y="66" fill="var(--shq-color-accent-solid)" font-size="10.5" font-weight="600" ${MONO}>USER QUERY</text>
      <text x="32" y="102" fill="var(--shq-color-fg)" font-size="18" font-weight="700" ${MONO}>"runing"</text>
      <rect x="32" y="120" width="132" height="26" rx="6" fill="var(--shq-color-warning-soft, rgba(245,158,11,0.14))" stroke="#f59e0b" stroke-width="1"/>
      <text x="42" y="137" fill="#d97706" font-size="10.5" font-weight="600" ${MONO}>missing "n" (edit 1)</text>

      <path d="M184 105 L228 105" ${LINE}/>

      <rect x="228" y="20" width="356" height="170" rx="12" ${CARD}/>
      <text x="246" y="46" fill="var(--shq-color-accent-solid)" font-size="10.5" font-weight="600" ${MONO}>LEVENSHTEIN AUTOMATON x FST</text>

      <text x="246" y="76" fill="var(--shq-color-fg-muted)" font-size="10" ${MONO}>0 edits</text>
      <circle cx="316" cy="72" r="12" ${SOLID_BOX}/><text x="312" y="76" fill="#fff" font-size="11" ${MONO}>r</text>
      <line x1="328" y1="72" x2="360" y2="72" ${LINE}/>
      <circle cx="372" cy="72" r="12" ${SOLID_BOX}/><text x="368" y="76" fill="#fff" font-size="11" ${MONO}>u</text>
      <line x1="384" y1="72" x2="416" y2="72" ${LINE}/>
      <circle cx="428" cy="72" r="12" ${SOLID_BOX}/><text x="424" y="76" fill="#fff" font-size="11" ${MONO}>n</text>

      <line x1="436" y1="81" x2="472" y2="120" stroke="#f59e0b" stroke-width="2" stroke-dasharray="4 3"/>

      <text x="246" y="134" fill="#d97706" font-size="10" ${MONO}>1 edit</text>
      <circle cx="484" cy="130" r="14" fill="rgba(245,158,11,0.16)" stroke="#f59e0b" stroke-width="1.6"/><text x="478" y="134" fill="#d97706" font-size="11" font-weight="700" ${MONO}>+n</text>
      <line x1="498" y1="130" x2="528" y2="130" ${LINE}/>
      <rect x="528" y="114" width="42" height="32" rx="8" ${ACCENT_BOX}/><text x="537" y="134" fill="var(--shq-color-accent-soft-ink)" font-size="11" font-weight="700" ${MONO}>ing</text>

      <text x="246" y="172" fill="var(--shq-color-fg-soft)" font-size="10.5" ${SANS}>Walks only valid dictionary branches without expanding permutations</text>

      <path d="M584 105 L622 105" ${LINE}/>

      <rect x="622" y="32" width="182" height="146" rx="12" ${ACCENT_BOX}/>
      <text x="638" y="58" fill="var(--shq-color-accent-soft-ink)" font-size="10.5" font-weight="700" ${MONO}>TYPO-RANKED ORDER</text>
      <rect x="638" y="72" width="150" height="34" rx="7" ${CARD}/>
      <text x="648" y="87" fill="var(--shq-color-fg)" font-size="11" font-weight="600" ${MONO}>Exact match first</text>
      <text x="648" y="100" fill="var(--shq-color-success)" font-size="9.5" ${MONO}>typos = 0</text>
      <rect x="638" y="116" width="150" height="34" rx="7" ${CARD}/>
      <text x="648" y="131" fill="var(--shq-color-fg)" font-size="11" font-weight="600" ${MONO}>"running" match</text>
      <text x="648" y="144" fill="#d97706" font-size="9.5" ${MONO}>typos = 1</text>
    `,
  },

  'instant-search': {
    eyebrow: 'Static-rank ordering + precomputed short prefixes',
    title: 'First-letter and two-letter prefixes answered from prebuilt top-K lists',
    caption: 'Segments store documents in static-rank order and keep ready top-K lists for one- and two-letter prefixes so unfinished last words never scan the whole index.',
    ariaLabel: 'Diagram showing keystroke prefix queries routing short prefixes to precomputed top-K lists and longer prefixes to direct FST traversal',
    viewBox: '0 0 820 215',
    svgInner: `
      <rect x="16" y="26" width="190" height="162" rx="12" ${CARD}/>
      <text x="32" y="52" fill="var(--shq-color-accent-solid)" font-size="10.5" font-weight="600" ${MONO}>KEYSTROKE STREAM</text>
      <rect x="32" y="66" width="158" height="30" rx="7" ${ACCENT_BOX}/><text x="44" y="85" fill="var(--shq-color-accent-soft-ink)" font-size="12" font-weight="700" ${MONO}>"r"</text><text x="114" y="85" fill="var(--shq-color-fg-muted)" font-size="10" ${MONO}>1 char</text>
      <rect x="32" y="104" width="158" height="30" rx="7" ${ACCENT_BOX}/><text x="44" y="123" fill="var(--shq-color-accent-soft-ink)" font-size="12" font-weight="700" ${MONO}>"ru"</text><text x="114" y="123" fill="var(--shq-color-fg-muted)" font-size="10" ${MONO}>2 chars</text>
      <rect x="32" y="142" width="158" height="30" rx="7" ${PANEL}/><text x="44" y="161" fill="var(--shq-color-fg)" font-size="12" font-weight="600" ${MONO}>"runn"</text><text x="114" y="161" fill="var(--shq-color-fg-muted)" font-size="10" ${MONO}>3+ chars</text>

      <path d="M206 81 L262 66" ${LINE}/>
      <path d="M206 119 L262 84" ${LINE}/>
      <path d="M206 157 L262 157" ${MUTED_LINE}/>

      <rect x="262" y="22" width="290" height="84" rx="12" ${ACCENT_BOX}/>
      <text x="278" y="46" fill="var(--shq-color-accent-soft-ink)" font-size="10.5" font-weight="700" ${MONO}>PRECOMPUTED TOP-K PREFIX TABLE</text>
      <text x="278" y="68" fill="var(--shq-color-fg)" font-size="11.5" ${SANS}>Built at segment write in static-rank order</text>
      <text x="278" y="88" fill="var(--shq-color-fg-muted)" font-size="10.5" ${MONO}>"r" -&gt; [top-K]   "ru" -&gt; [top-K]</text>

      <rect x="262" y="122" width="290" height="68" rx="12" ${CARD}/>
      <text x="278" y="146" fill="var(--shq-color-fg)" font-size="10.5" font-weight="600" ${MONO}>DIRECT FST PREFIX WALK</text>
      <text x="278" y="168" fill="var(--shq-color-fg-muted)" font-size="11" ${SANS}>Narrow term range walked straight on mmap</text>

      <path d="M552 64 L596 108" ${LINE}/>
      <path d="M552 156 L596 114" ${MUTED_LINE}/>

      <rect x="596" y="44" width="208" height="128" rx="12" ${CARD}/>
      <text x="612" y="70" fill="var(--shq-color-success)" font-size="10.5" font-weight="700" ${MONO}>STABLE TOP RESULTS</text>
      <text x="612" y="96" fill="var(--shq-color-fg)" font-size="12" font-weight="600" ${SANS}>Same ranking pipeline</text>
      <text x="612" y="116" fill="var(--shq-color-fg-muted)" font-size="11" ${SANS}>Results stay steady as</text>
      <text x="612" y="133" fill="var(--shq-color-fg-muted)" font-size="11" ${SANS}>each character is typed.</text>
    `,
  },

  'relevance-ranking': {
    eyebrow: 'Deterministic 6-stage tie-breaker cascade',
    title: 'One transparent ranking pipeline across every API',
    caption: 'Every candidate document is ordered through a fixed cascade of signals, so you can predict and inspect why any hit ranks above another.',
    ariaLabel: 'Six-stage ranking cascade diagram: words matched, typos, proximity, field weight, exactness, and custom sort',
    viewBox: '0 0 820 190',
    svgInner: `
      ${[
        ['1', 'Words', 'matched'],
        ['2', 'Typos', 'fewest edits'],
        ['3', 'Proximity', 'word span'],
        ['4', 'Field wt', 'title > body'],
        ['5', 'Exactness', 'full token'],
        ['6', 'Custom', 'popularity'],
      ].map(([n, title, sub], i) => {
        const x = 16 + i * 133
        const box = i === 0 || i === 5 ? ACCENT_BOX : CARD
        const arrow = i < 5 ? `<path d="M${x + 118} 95 L${x + 133} 95" ${LINE}/>` : ''
        return `
          <rect x="${x}" y="38" width="118" height="114" rx="12" ${box}/>
          <circle cx="${x + 26}" cy="64" r="11" ${SOLID_BOX}/>
          <text x="${x + 22}" y="68" fill="#fff" font-size="11" font-weight="700" ${MONO}>${n}</text>
          <text x="${x + 16}" y="102" fill="var(--shq-color-fg)" font-size="13" font-weight="700" ${SANS}>${title}</text>
          <text x="${x + 16}" y="122" fill="var(--shq-color-fg-muted)" font-size="10.5" ${MONO}>${sub}</text>
          ${arrow}
        `
      }).join('')}
      <text x="16" y="176" fill="var(--shq-color-fg-soft)" font-size="10.5" ${MONO}>Typesense text_match + sort_by and Meilisearch rankingRules both map onto this single cascade</text>
    `,
  },

  'filters-and-facets': {
    eyebrow: 'Column store + Roaring bitmaps',
    title: 'Bitwise filter evaluation applied before ranking and faceting',
    caption: 'Filterable columns evaluate into Roaring bitmaps that combine with set AND/OR operations before scoring, then aggregate exact facet counts.',
    ariaLabel: 'Diagram showing columnar filters combined via Roaring bitmap set operations feeding ranked hits and facet count buckets',
    viewBox: '0 0 820 215',
    svgInner: `
      <rect x="16" y="24" width="210" height="72" rx="11" ${CARD}/>
      <text x="32" y="48" fill="var(--shq-color-accent-solid)" font-size="10.5" font-weight="600" ${MONO}>brand := Acme</text>
      <text x="32" y="72" fill="var(--shq-color-fg-muted)" font-size="11" ${MONO}>[1, 0, 1, 1, 0, 1, 0, 1]</text>

      <rect x="16" y="116" width="210" height="72" rx="11" ${CARD}/>
      <text x="32" y="140" fill="var(--shq-color-accent-solid)" font-size="10.5" font-weight="600" ${MONO}>price &lt; 100</text>
      <text x="32" y="164" fill="var(--shq-color-fg-muted)" font-size="11" ${MONO}>[1, 1, 0, 1, 0, 1, 1, 0]</text>

      <path d="M226 60 L290 102" ${LINE}/>
      <path d="M226 152 L290 112" ${LINE}/>

      <rect x="290" y="54" width="218" height="106" rx="12" ${ACCENT_BOX}/>
      <text x="308" y="80" fill="var(--shq-color-accent-soft-ink)" font-size="10.5" font-weight="700" ${MONO}>ROARING BITMAP AND</text>
      <text x="308" y="108" fill="var(--shq-color-fg)" font-size="13" font-weight="700" ${MONO}>[1, 0, 0, 1, 0, 1, 0, 0]</text>
      <text x="308" y="134" fill="var(--shq-color-fg-muted)" font-size="10.5" ${SANS}>Applied before text or vector ranking</text>

      <path d="M508 88 L566 64" ${LINE}/>
      <path d="M508 124 L566 148" ${LINE}/>

      <rect x="566" y="24" width="238" height="76" rx="11" ${CARD}/>
      <text x="582" y="48" fill="var(--shq-color-success)" font-size="10.5" font-weight="700" ${MONO}>FILTERED TOP HITS</text>
      <text x="582" y="72" fill="var(--shq-color-fg-muted)" font-size="11" ${SANS}>Only qualifying doc IDs are scored</text>

      <rect x="566" y="114" width="238" height="78" rx="11" ${CARD}/>
      <text x="582" y="138" fill="var(--shq-color-accent-solid)" font-size="10.5" font-weight="700" ${MONO}>FACET COUNTS</text>
      <text x="582" y="160" fill="var(--shq-color-fg)" font-size="11" ${MONO}>color: black (14) · blue (9)</text>
      <text x="582" y="177" fill="var(--shq-color-fg-muted)" font-size="10.5" ${MONO}>brand: Acme (23)</text>
    `,
  },

  'sorting-and-grouping': {
    eyebrow: 'Columnar sort + variant deduplication',
    title: 'Read sort keys from columns and fold variants by group key',
    caption: 'Sortable and groupable fields live in compact columns, avoiding document decompression while collapsing duplicate variants into one hit per product.',
    ariaLabel: 'Diagram showing columnar price sort and group_by folding duplicate SKU variants into deduplicated product hits',
    viewBox: '0 0 820 210',
    svgInner: `
      <rect x="16" y="26" width="224" height="158" rx="12" ${CARD}/>
      <text x="32" y="52" fill="var(--shq-color-accent-solid)" font-size="10.5" font-weight="600" ${MONO}>COLUMNAR SORT KEYS</text>
      <text x="32" y="78" fill="var(--shq-color-fg)" font-size="11" ${MONO}>doc#4  price: 79  prod: A</text>
      <text x="32" y="102" fill="var(--shq-color-fg-muted)" font-size="11" ${MONO}>doc#9  price: 82  prod: A</text>
      <text x="32" y="126" fill="var(--shq-color-fg)" font-size="11" ${MONO}>doc#2  price: 89  prod: B</text>
      <text x="32" y="150" fill="var(--shq-color-fg-muted)" font-size="11" ${MONO}>doc#7  price: 94  prod: B</text>

      <path d="M240 105 L288 105" ${LINE}/>

      <rect x="288" y="42" width="214" height="126" rx="12" ${ACCENT_BOX}/>
      <text x="306" y="70" fill="var(--shq-color-accent-soft-ink)" font-size="10.5" font-weight="700" ${MONO}>GROUP_BY = product_id</text>
      <text x="306" y="96" fill="var(--shq-color-fg)" font-size="11.5" font-weight="600" ${SANS}>group_limit = 1</text>
      <text x="306" y="118" fill="var(--shq-color-fg-muted)" font-size="10.5" ${SANS}>Reads compact columns</text>
      <text x="306" y="135" fill="var(--shq-color-fg-muted)" font-size="10.5" ${SANS}>without loading doc blobs</text>

      <path d="M502 105 L548 105" ${LINE}/>

      <rect x="548" y="34" width="256" height="142" rx="12" ${CARD}/>
      <text x="564" y="60" fill="var(--shq-color-success)" font-size="10.5" font-weight="700" ${MONO}>DEDUPLICATED PAGE</text>
      <rect x="564" y="74" width="224" height="38" rx="8" ${PANEL}/>
      <text x="576" y="91" fill="var(--shq-color-fg)" font-size="11.5" font-weight="600" ${SANS}>Product A (lowest price)</text>
      <text x="576" y="105" fill="var(--shq-color-fg-muted)" font-size="10" ${MONO}>folded 1 extra variant</text>
      <rect x="564" y="122" width="224" height="38" rx="8" ${PANEL}/>
      <text x="576" y="139" fill="var(--shq-color-fg)" font-size="11.5" font-weight="600" ${SANS}>Product B (lowest price)</text>
      <text x="576" y="153" fill="var(--shq-color-fg-muted)" font-size="10" ${MONO}>folded 1 extra variant</text>
    `,
  },

  'geo-search': {
    eyebrow: 'Spatial column + bitmap composition',
    title: 'Radius, bounding box, and distance sort inside one query',
    caption: 'Geo filters emit the exact same Roaring bitmaps as attribute filters, so location constraints compose seamlessly with full-text, facets, and vectors.',
    ariaLabel: 'Diagram showing a spatial coordinate grid with radius circle and bounding box intersecting text search into distance-sorted hits',
    viewBox: '0 0 820 215',
    svgInner: `
      <rect x="16" y="20" width="290" height="175" rx="12" ${CARD}/>
      <line x1="16" y1="78" x2="306" y2="78" stroke="var(--shq-color-line)" stroke-width="1"/>
      <line x1="16" y1="136" x2="306" y2="136" stroke="var(--shq-color-line)" stroke-width="1"/>
      <line x1="112" y1="20" x2="112" y2="195" stroke="var(--shq-color-line)" stroke-width="1"/>
      <line x1="208" y1="20" x2="208" y2="195" stroke="var(--shq-color-line)" stroke-width="1"/>
      <circle cx="158" cy="108" r="62" fill="var(--shq-color-accent-soft)" stroke="var(--shq-color-accent-solid)" stroke-width="1.8" stroke-dasharray="5 3"/>
      <circle cx="158" cy="108" r="6" ${SOLID_BOX}/>
      <circle cx="136" cy="92" r="5" fill="var(--shq-color-success)"/>
      <circle cx="182" cy="122" r="5" fill="var(--shq-color-success)"/>
      <circle cx="164" cy="70" r="5" fill="var(--shq-color-success)"/>
      <circle cx="62" cy="54" r="4" fill="var(--shq-color-fg-subtle)"/>
      <circle cx="268" cy="160" r="4" fill="var(--shq-color-fg-subtle)"/>
      <text x="28" y="40" fill="var(--shq-color-accent-solid)" font-size="10.5" font-weight="600" ${MONO}>_geoRadius(lat, lng, r)</text>

      <path d="M306 108 L358 108" ${LINE}/>

      <rect x="358" y="42" width="186" height="132" rx="12" ${ACCENT_BOX}/>
      <text x="374" y="68" fill="var(--shq-color-accent-soft-ink)" font-size="10.5" font-weight="700" ${MONO}>GEO BITMAP</text>
      <text x="374" y="96" fill="var(--shq-color-fg)" font-size="11.5" font-weight="600" ${SANS}>AND text("coffee")</text>
      <text x="374" y="118" fill="var(--shq-color-fg-muted)" font-size="10.5" ${SANS}>AND open_now=true</text>
      <text x="374" y="146" fill="var(--shq-color-accent-soft-ink)" font-size="10.5" ${MONO}>sort: _geoPoint:asc</text>

      <path d="M544 108 L586 108" ${LINE}/>

      <rect x="586" y="34" width="218" height="148" rx="12" ${CARD}/>
      <text x="602" y="60" fill="var(--shq-color-success)" font-size="10.5" font-weight="700" ${MONO}>NEAREST MATCHES</text>
      <rect x="602" y="74" width="186" height="28" rx="6" ${PANEL}/><text x="612" y="92" fill="var(--shq-color-fg)" font-size="11" ${MONO}>#1 Cafe Marais</text>
      <rect x="602" y="108" width="186" height="28" rx="6" ${PANEL}/><text x="612" y="126" fill="var(--shq-color-fg)" font-size="11" ${MONO}>#2 Espresso Lab</text>
      <rect x="602" y="142" width="186" height="26" rx="6" ${PANEL}/><text x="612" y="159" fill="var(--shq-color-fg-muted)" font-size="10.5" ${MONO}>#3 Roasters Rue</text>
    `,
  },

  'synonyms-and-curation': {
    eyebrow: 'Vocabulary expansion + editorial merchandising',
    title: 'Expand synonyms at query time and pin or hide key hits',
    caption: 'Synonyms broaden query recall during analysis while curation rules pin promoted items or hide unwanted matches without reindexing.',
    ariaLabel: 'Diagram showing synonym expansion from sneakers to trainers and curation rules pinning or hiding documents in final hits',
    viewBox: '0 0 820 210',
    svgInner: `
      <rect x="16" y="48" width="166" height="114" rx="12" ${CARD}/>
      <text x="32" y="74" fill="var(--shq-color-accent-solid)" font-size="10.5" font-weight="600" ${MONO}>QUERY</text>
      <text x="32" y="106" fill="var(--shq-color-fg)" font-size="16" font-weight="700" ${MONO}>"sneakers"</text>
      <text x="32" y="136" fill="var(--shq-color-fg-muted)" font-size="10.5" ${SANS}>+ saved preset</text>

      <path d="M182 105 L224 105" ${LINE}/>

      <rect x="224" y="26" width="234" height="158" rx="12" ${ACCENT_BOX}/>
      <text x="240" y="52" fill="var(--shq-color-accent-soft-ink)" font-size="10.5" font-weight="700" ${MONO}>SYNONYM EXPANSION</text>
      <rect x="240" y="68" width="202" height="28" rx="7" ${CARD}/><text x="252" y="86" fill="var(--shq-color-fg)" font-size="11" ${MONO}>"sneakers"</text>
      <rect x="240" y="104" width="202" height="28" rx="7" ${CARD}/><text x="252" y="122" fill="var(--shq-color-fg)" font-size="11" ${MONO}>"trainers"</text>
      <rect x="240" y="140" width="202" height="28" rx="7" ${CARD}/><text x="252" y="158" fill="var(--shq-color-fg)" font-size="11" ${MONO}>"running shoes"</text>

      <path d="M458 105 L502 105" ${LINE}/>

      <rect x="502" y="26" width="302" height="158" rx="12" ${CARD}/>
      <text x="520" y="52" fill="var(--shq-color-success)" font-size="10.5" font-weight="700" ${MONO}>CURATION OVERRIDES</text>
      <rect x="520" y="68" width="266" height="32" rx="7" ${ACCENT_BOX}/>
      <text x="532" y="88" fill="var(--shq-color-accent-soft-ink)" font-size="11" font-weight="700" ${MONO}>PIN #1  Featured Release</text>
      <rect x="520" y="108" width="266" height="28" rx="7" ${PANEL}/>
      <text x="532" y="126" fill="var(--shq-color-fg)" font-size="11" ${MONO}>#2..N   Organic ranked matches</text>
      <rect x="520" y="144" width="266" height="26" rx="7" fill="rgba(239,68,68,0.08)" stroke="rgba(239,68,68,0.4)" stroke-width="1"/>
      <text x="532" y="161" fill="#ef4444" font-size="10.5" ${MONO}>HIDE    Discontinued SKU</text>
    `,
  },

  languages: {
    eyebrow: 'Deterministic Unicode analysis + zero-alloc stemming',
    title: 'Identical normalization and stemming at index time and query time',
    caption: 'Case folding, accent folding, in-place multi-language stemming (EN/FR/DE/ES/PT/IT/NL), stop words, and CJK bigram tokenization ensure queries match inflections cleanly.',
    ariaLabel: 'Diagram showing Unicode text analysis and Porter2 stemming converting Running Zurich Cafe and CJK scripts into normalized stems and bigrams',
    viewBox: '0 0 820 205',
    svgInner: `
      <rect x="16" y="34" width="166" height="136" rx="12" ${CARD}/>
      <text x="32" y="60" fill="var(--shq-color-accent-solid)" font-size="10.5" font-weight="600" ${MONO}>RAW INPUT</text>
      <text x="32" y="92" fill="var(--shq-color-fg)" font-size="13.5" font-weight="700" ${SANS}>"Running Café"</text>
      <text x="32" y="120" fill="var(--shq-color-fg)" font-size="13.5" font-weight="700" ${SANS}>"Zürich Studies"</text>
      <text x="32" y="148" fill="var(--shq-color-fg)" font-size="13.5" font-weight="700" ${SANS}>"東京都渋谷"</text>

      <path d="M182 102 L214 102" ${LINE}/>

      ${[
        ['Case & Accent', 'ü->u  é->e'],
        ['Stemming', 'running->run'],
        ['CJK Bigrams', '東京 / 京都'],
      ].map(([title, sub], i) => {
        const x = 214 + i * 142
        return `
          <rect x="${x}" y="42" width="126" height="120" rx="11" ${i === 1 ? SOLID_BOX : ACCENT_BOX}/>
          <text x="${x + 12}" y="80" fill="${i === 1 ? '#ffffff' : 'var(--shq-color-fg)'}" font-size="12" font-weight="700" ${SANS}>${title}</text>
          <text x="${x + 12}" y="106" fill="${i === 1 ? '#d4d4d8' : 'var(--shq-color-fg-muted)'}" font-size="10.5" ${MONO}>${sub}</text>
          ${i === 1 ? `<text x="${x + 12}" y="132" fill="#fb923c" font-size="9.5" ${MONO}>EN·FR·DE·ES·PT·IT·NL</text>` : ''}
          ${i < 2 ? `<path d="M${x + 126} 102 L${x + 142} 102" ${LINE}/>` : ''}
        `
      }).join('')}

      <path d="M624 102 L652 102" ${LINE}/>

      <rect x="652" y="34" width="152" height="136" rx="12" ${CARD}/>
      <text x="668" y="60" fill="var(--shq-color-success)" font-size="10.5" font-weight="700" ${MONO}>INDEX TOKENS</text>
      <rect x="668" y="74" width="120" height="24" rx="6" ${PANEL}/><text x="678" y="90" fill="var(--shq-color-fg)" font-size="11" ${MONO}>run · cafe</text>
      <rect x="668" y="104" width="120" height="24" rx="6" ${PANEL}/><text x="678" y="120" fill="var(--shq-color-fg)" font-size="11" ${MONO}>zurich · studi</text>
      <rect x="668" y="134" width="120" height="24" rx="6" ${PANEL}/><text x="678" y="150" fill="var(--shq-color-fg-muted)" font-size="10.5" ${MONO}>東京 · 京都</text>
    `,
  },

  // ── VECTORS (3) ─────────────────────────────────────────────────────────────
  'vector-search': {
    eyebrow: 'Memory-mapped quantized HNSW graph',
    title: 'Multi-layer navigable small-world graph stored directly on disk',
    caption: 'Search enters at the sparse upper layer, leaps toward the target neighbourhood, and descends to dense Layer 0 using int8 or binary quantized vectors.',
    ariaLabel: 'Diagram showing three-layer HNSW vector graph traversal from coarse Layer 2 down to dense Layer 0 with int8 quantization',
    viewBox: '0 0 820 225',
    svgInner: `
      <rect x="16" y="20" width="530" height="185" rx="12" ${CARD}/>
      <text x="34" y="44" fill="var(--shq-color-accent-solid)" font-size="10.5" font-weight="700" ${MONO}>MEMORY-MAPPED HNSW LAYERS (ON DISK)</text>

      <!-- Layer 2 -->
      <rect x="34" y="56" width="494" height="36" rx="8" ${PANEL}/>
      <text x="46" y="78" fill="var(--shq-color-fg-muted)" font-size="10" ${MONO}>Layer 2</text>
      <circle cx="160" cy="74" r="6" ${SOLID_BOX}/>
      <line x1="166" y1="74" x2="386" y2="74" ${LINE}/>
      <circle cx="392" cy="74" r="6" ${SOLID_BOX}/>

      <!-- Layer 1 -->
      <rect x="34" y="104" width="494" height="36" rx="8" ${PANEL}/>
      <text x="46" y="126" fill="var(--shq-color-fg-muted)" font-size="10" ${MONO}>Layer 1</text>
      <line x1="392" y1="80" x2="392" y2="116" stroke="#06b6d4" stroke-width="1.6" stroke-dasharray="3 2"/>
      <circle cx="160" cy="122" r="5" fill="var(--shq-color-fg-subtle)"/>
      <circle cx="290" cy="122" r="5" fill="var(--shq-color-fg-subtle)"/>
      <circle cx="392" cy="122" r="6" ${SOLID_BOX}/>
      <line x1="398" y1="122" x2="454" y2="122" ${LINE}/>
      <circle cx="460" cy="122" r="6" ${SOLID_BOX}/>

      <!-- Layer 0 -->
      <rect x="34" y="152" width="494" height="38" rx="8" ${ACCENT_BOX}/>
      <text x="46" y="175" fill="var(--shq-color-accent-soft-ink)" font-size="10" font-weight="700" ${MONO}>Layer 0</text>
      <line x1="460" y1="128" x2="460" y2="164" stroke="#06b6d4" stroke-width="1.6" stroke-dasharray="3 2"/>
      ${[128, 178, 228, 280, 336, 392].map(cx => `<circle cx="${cx}" cy="171" r="4.5" fill="var(--shq-color-fg-subtle)"/>`).join('')}
      <circle cx="460" cy="171" r="6.5" fill="var(--shq-color-success)"/>
      <circle cx="496" cy="171" r="6.5" fill="var(--shq-color-success)"/>
      <line x1="466" y1="171" x2="490" y2="171" stroke="var(--shq-color-success)" stroke-width="2"/>

      <path d="M546 112 L584 112" ${LINE}/>

      <rect x="584" y="28" width="220" height="170" rx="12" ${CARD}/>
      <text x="600" y="54" fill="var(--shq-color-accent-solid)" font-size="10.5" font-weight="700" ${MONO}>QUANTIZED STORAGE</text>
      <rect x="600" y="70" width="188" height="46" rx="8" ${ACCENT_BOX}/>
      <text x="612" y="90" fill="var(--shq-color-accent-soft-ink)" font-size="11.5" font-weight="700" ${MONO}>int8 scalar quant</text>
      <text x="612" y="106" fill="var(--shq-color-fg-muted)" font-size="10" ${SANS}>Compact SIMD dot products</text>
      <rect x="600" y="128" width="188" height="46" rx="8" ${PANEL}/>
      <text x="612" y="148" fill="var(--shq-color-fg)" font-size="11.5" font-weight="600" ${MONO}>Binary option</text>
      <text x="612" y="164" fill="var(--shq-color-fg-muted)" font-size="10" ${SANS}>Ultra-compact Hamming walk</text>
    `,
  },

  'filtered-vector-search': {
    eyebrow: 'In-traversal bitmap filtering',
    title: 'Filter bitmaps guide the HNSW walk during traversal',
    caption: 'Evaluating the filter into a Roaring bitmap up front lets the graph traversal consider only qualifying documents so every returned slot is full.',
    ariaLabel: 'Diagram showing a Roaring filter bitmap consulting HNSW traversal live to return only qualifying nearest neighbours',
    viewBox: '0 0 820 210',
    svgInner: `
      <rect x="16" y="34" width="212" height="142" rx="12" ${CARD}/>
      <text x="32" y="60" fill="var(--shq-color-accent-solid)" font-size="10.5" font-weight="700" ${MONO}>PRE-FILTER BITMAP</text>
      <text x="32" y="88" fill="var(--shq-color-fg)" font-size="12" font-weight="600" ${MONO}>lang := en</text>
      <text x="32" y="108" fill="var(--shq-color-fg-muted)" font-size="11" ${MONO}>AND in_stock = true</text>
      <rect x="32" y="126" width="178" height="30" rx="6" ${ACCENT_BOX}/>
      <text x="42" y="145" fill="var(--shq-color-accent-soft-ink)" font-size="11" ${MONO}>bitmap: {2, 5, 8, 12}</text>

      <path d="M228 105 L278 105" ${LINE}/>

      <rect x="278" y="22" width="280" height="166" rx="12" ${CARD}/>
      <text x="294" y="48" fill="var(--shq-color-accent-solid)" font-size="10.5" font-weight="700" ${MONO}>FILTER-AWARE HNSW WALK</text>
      <line x1="330" y1="92" x2="404" y2="76" ${MUTED_LINE} stroke-dasharray="3 3"/>
      <line x1="330" y1="92" x2="412" y2="132" ${LINE}/>
      <line x1="412" y1="132" x2="500" y2="104" ${LINE}/>
      <circle cx="330" cy="92" r="14" ${ACCENT_BOX}/><text x="326" y="96" fill="var(--shq-color-accent-soft-ink)" font-size="11" font-weight="700" ${MONO}>2</text>
      <circle cx="404" cy="76" r="13" fill="rgba(239,68,68,0.1)" stroke="#ef4444" stroke-dasharray="3 2"/><text x="399" y="80" fill="#ef4444" font-size="10.5" ${MONO}>4</text>
      <circle cx="412" cy="132" r="14" fill="rgba(16,185,129,0.16)" stroke="var(--shq-color-success)" stroke-width="1.6"/><text x="408" y="136" fill="var(--shq-color-success)" font-size="11" font-weight="700" ${MONO}>5</text>
      <circle cx="500" cy="104" r="14" fill="rgba(16,185,129,0.16)" stroke="var(--shq-color-success)" stroke-width="1.6"/><text x="496" y="108" fill="var(--shq-color-success)" font-size="11" font-weight="700" ${MONO}>8</text>
      <text x="294" y="172" fill="var(--shq-color-fg-soft)" font-size="10.5" ${SANS}>Node 4 filtered out in-flight; walk continues to k full hits</text>

      <path d="M558 105 L600 105" ${LINE}/>

      <rect x="600" y="38" width="204" height="134" rx="12" ${ACCENT_BOX}/>
      <text x="616" y="64" fill="var(--shq-color-accent-soft-ink)" font-size="10.5" font-weight="700" ${MONO}>COMPLETE TOP-K</text>
      <text x="616" y="94" fill="var(--shq-color-fg)" font-size="12" font-weight="600" ${SANS}>Full result page</text>
      <text x="616" y="114" fill="var(--shq-color-fg-muted)" font-size="11" ${SANS}>Every neighbour matches</text>
      <text x="616" y="131" fill="var(--shq-color-fg-muted)" font-size="11" ${SANS}>both vector + filter rules.</text>
    `,
  },

  'hybrid-search': {
    eyebrow: 'Dual-lane lexical + semantic rank fusion',
    title: 'Exact keywords and dense vectors merged via Reciprocal Rank Fusion',
    caption: 'Both lanes execute under the same filter bitmap and merge through rank fusion so exact SKU codes and natural-language intent rank together.',
    ariaLabel: 'Diagram showing lexical FST lane and vector HNSW lane merging through Reciprocal Rank Fusion into one unified ranked result list',
    viewBox: '0 0 820 215',
    svgInner: `
      <rect x="16" y="54" width="150" height="106" rx="12" ${CARD}/>
      <text x="30" y="80" fill="var(--shq-color-accent-solid)" font-size="10.5" font-weight="700" ${MONO}>ONE REQUEST</text>
      <text x="30" y="106" fill="var(--shq-color-fg)" font-size="11" ${MONO}>q + vector</text>
      <text x="30" y="128" fill="var(--shq-color-fg-muted)" font-size="10.5" ${MONO}>+ shared filter</text>

      <path d="M166 90 L216 62" ${LINE}/>
      <path d="M166 124 L216 154" stroke="#06b6d4" stroke-width="1.8"/>

      <rect x="216" y="24" width="218" height="72" rx="11" ${ACCENT_BOX}/>
      <text x="232" y="48" fill="var(--shq-color-accent-soft-ink)" font-size="10.5" font-weight="700" ${MONO}>LEXICAL LANE (FST)</text>
      <text x="232" y="72" fill="var(--shq-color-fg)" font-size="11" ${SANS}>Exact tokens, names &amp; codes</text>

      <rect x="216" y="118" width="218" height="72" rx="11" fill="rgba(6,182,212,0.1)" stroke="#06b6d4" stroke-width="1.5"/>
      <text x="232" y="142" fill="#0891b2" font-size="10.5" font-weight="700" ${MONO}>VECTOR LANE (HNSW)</text>
      <text x="232" y="166" fill="var(--shq-color-fg)" font-size="11" ${SANS}>Paraphrase &amp; semantic meaning</text>

      <path d="M434 60 L488 96" ${LINE}/>
      <path d="M434 154 L488 118" stroke="#06b6d4" stroke-width="1.8"/>

      <rect x="488" y="64" width="118" height="86" rx="12" ${SOLID_BOX}/>
      <text x="510" y="102" fill="#fff" font-size="14" font-weight="700" ${MONO}>RRF</text>
      <text x="504" y="124" fill="#d4d4d8" font-size="10.5" ${SANS}>Rank fusion</text>

      <path d="M606 107 L642 107" ${LINE}/>

      <rect x="642" y="36" width="162" height="142" rx="12" ${CARD}/>
      <text x="658" y="62" fill="var(--shq-color-success)" font-size="10.5" font-weight="700" ${MONO}>UNIFIED LIST</text>
      <rect x="658" y="76" width="130" height="26" rx="6" ${ACCENT_BOX}/><text x="668" y="93" fill="var(--shq-color-fg)" font-size="10.5" ${MONO}>#1 Both lanes</text>
      <rect x="658" y="108" width="130" height="26" rx="6" ${PANEL}/><text x="668" y="125" fill="var(--shq-color-fg)" font-size="10.5" ${MONO}>#2 Semantic</text>
      <rect x="658" y="140" width="130" height="26" rx="6" ${PANEL}/><text x="668" y="157" fill="var(--shq-color-fg-muted)" font-size="10.5" ${MONO}>#3 Exact code</text>
    `,
  },

  // ── ENGINE (6) ──────────────────────────────────────────────────────────────
  'on-disk-indexes': {
    eyebrow: 'Immutable mmap segments + OS page cache',
    title: 'Index files live on NVMe; RAM caches only the hot working set',
    caption: 'A restart reopens the existing segment files immediately with no rebuild, and datasets can grow far beyond physical memory.',
    ariaLabel: 'Diagram showing compact OS page cache above memory-mapped immutable .zseg segments and block-compressed document store on NVMe',
    viewBox: '0 0 820 215',
    svgInner: `
      <rect x="16" y="20" width="380" height="175" rx="12" ${CARD}/>
      <text x="34" y="46" fill="var(--shq-color-accent-solid)" font-size="10.5" font-weight="700" ${MONO}>RAM (BOUNDED WORKING SET)</text>
      <rect x="34" y="64" width="206" height="110" rx="10" ${ACCENT_BOX}/>
      <text x="48" y="90" fill="var(--shq-color-accent-soft-ink)" font-size="12" font-weight="700" ${SANS}>OS Page Cache</text>
      <text x="48" y="112" fill="var(--shq-color-fg-muted)" font-size="10.5" ${SANS}>Hot FST roots &amp; active blocks</text>
      <text x="48" y="132" fill="var(--shq-color-fg-muted)" font-size="10.5" ${SANS}>Evicts cold pages cleanly</text>
      <text x="48" y="156" fill="var(--shq-color-success)" font-size="10" font-weight="600" ${MONO}>ZERO HEAP PINNING</text>

      <rect x="252" y="64" width="128" height="110" rx="10" ${PANEL}/>
      <text x="266" y="90" fill="var(--shq-color-fg)" font-size="11.5" font-weight="600" ${SANS}>Memtable</text>
      <text x="266" y="112" fill="var(--shq-color-fg-muted)" font-size="10" ${SANS}>Fresh writes</text>
      <text x="266" y="128" fill="var(--shq-color-fg-muted)" font-size="10" ${SANS}>before flush</text>

      <path d="M396 108 L434 108" ${LINE} stroke-dasharray="4 3"/>

      <rect x="434" y="20" width="370" height="175" rx="12" ${CARD}/>
      <text x="452" y="46" fill="var(--shq-color-success)" font-size="10.5" font-weight="700" ${MONO}>NVME DISK (MMAP IMMUTABLE FILES)</text>
      <rect x="452" y="64" width="104" height="54" rx="8" ${PANEL}/><text x="466" y="88" fill="var(--shq-color-fg)" font-size="11" font-weight="600" ${MONO}>seg_01.zseg</text><text x="466" y="106" fill="var(--shq-color-fg-soft)" font-size="9.5" ${MONO}>FST + postings</text>
      <rect x="566" y="64" width="104" height="54" rx="8" ${PANEL}/><text x="580" y="88" fill="var(--shq-color-fg)" font-size="11" font-weight="600" ${MONO}>seg_02.zseg</text><text x="580" y="106" fill="var(--shq-color-fg-soft)" font-size="9.5" ${MONO}>columns + vec</text>
      <rect x="680" y="64" width="108" height="54" rx="8" ${PANEL}/><text x="692" y="88" fill="var(--shq-color-fg)" font-size="11" font-weight="600" ${MONO}>seg_03.zseg</text><text x="692" y="106" fill="var(--shq-color-fg-soft)" font-size="9.5" ${MONO}>immutable</text>
      <rect x="452" y="130" width="336" height="44" rx="8" ${ACCENT_BOX}/>
      <text x="468" y="156" fill="var(--shq-color-accent-soft-ink)" font-size="11" font-weight="600" ${MONO}>Block-compressed document store · instant restart</text>
    `,
  },

  'bulk-import': {
    eyebrow: 'Bounded-memory streaming ingestion',
    title: 'Stream millions of NDJSON docs directly into disk segments',
    caption: 'Imports fill a fixed-size buffer, flush immutable segments sequentially to NVMe, and compact them in the background while searches keep running.',
    ariaLabel: 'Diagram showing streaming NDJSON bulk import filling a fixed memory buffer, flushing immutable disk segments, and merging in the background',
    viewBox: '0 0 820 205',
    svgInner: `
      <rect x="16" y="38" width="176" height="128" rx="12" ${CARD}/>
      <text x="32" y="64" fill="var(--shq-color-accent-solid)" font-size="10.5" font-weight="700" ${MONO}>NDJSON STREAM</text>
      <text x="32" y="92" fill="var(--shq-color-fg-muted)" font-size="10.5" ${MONO}>{"id":"1",...}</text>
      <text x="32" y="112" fill="var(--shq-color-fg-muted)" font-size="10.5" ${MONO}>{"id":"2",...}</text>
      <text x="32" y="132" fill="var(--shq-color-fg-muted)" font-size="10.5" ${MONO}>{"id":"3",...}</text>

      <path d="M192 102 L236 102" ${LINE}/>

      <rect x="236" y="38" width="166" height="128" rx="12" ${ACCENT_BOX}/>
      <text x="252" y="64" fill="var(--shq-color-accent-soft-ink)" font-size="10.5" font-weight="700" ${MONO}>FIXED RAM BUFFER</text>
      <rect x="252" y="82" width="134" height="18" rx="4" ${SOLID_BOX}/>
      <text x="252" y="122" fill="var(--shq-color-fg)" font-size="11" font-weight="600" ${SANS}>Bounded ceiling</text>
      <text x="252" y="142" fill="var(--shq-color-fg-muted)" font-size="10" ${SANS}>Never doubles heap</text>

      <path d="M402 102 L446 102" ${LINE}/>

      <rect x="446" y="26" width="166" height="152" rx="12" ${CARD}/>
      <text x="462" y="52" fill="var(--shq-color-accent-solid)" font-size="10.5" font-weight="700" ${MONO}>FLUSH SEGMENTS</text>
      <rect x="462" y="68" width="134" height="28" rx="6" ${PANEL}/><text x="476" y="86" fill="var(--shq-color-fg)" font-size="10.5" ${MONO}>part_01.zseg</text>
      <rect x="462" y="102" width="134" height="28" rx="6" ${PANEL}/><text x="476" y="120" fill="var(--shq-color-fg)" font-size="10.5" ${MONO}>part_02.zseg</text>
      <rect x="462" y="136" width="134" height="28" rx="6" ${PANEL}/><text x="476" y="154" fill="var(--shq-color-fg)" font-size="10.5" ${MONO}>part_03.zseg</text>

      <path d="M612 102 L652 102" ${LINE}/>

      <rect x="652" y="38" width="152" height="128" rx="12" ${CARD}/>
      <text x="668" y="64" fill="var(--shq-color-success)" font-size="10.5" font-weight="700" ${MONO}>BG MERGE</text>
      <rect x="668" y="82" width="120" height="46" rx="8" ${ACCENT_BOX}/>
      <text x="680" y="104" fill="var(--shq-color-accent-soft-ink)" font-size="11" font-weight="700" ${MONO}>merged.zseg</text>
      <text x="680" y="120" fill="var(--shq-color-fg-muted)" font-size="9.5" ${SANS}>live reads stay up</text>
    `,
  },

  'atomic-swaps': {
    eyebrow: 'Side-by-side disk rebuild + single-step alias flip',
    title: 'Build a fresh release beside live traffic and flip in one call',
    caption: 'Because the new collection sits on disk rather than competing for RAM, you can build, verify, flip the alias atomically, or roll back instantaneously.',
    ariaLabel: 'Diagram showing alias products flipping atomically from live products_v1 to newly built products_v2 on disk',
    viewBox: '0 0 820 210',
    svgInner: `
      <rect x="16" y="64" width="180" height="82" rx="12" ${SOLID_BOX}/>
      <text x="34" y="92" fill="#fb923c" font-size="10" font-weight="600" ${MONO}>CLIENT ALIAS</text>
      <text x="34" y="120" fill="#fff" font-size="16" font-weight="700" ${MONO}>"products"</text>

      <path d="M196 92 L292 64" ${MUTED_LINE} stroke-dasharray="4 4"/>
      <path d="M196 118 L292 146" ${LINE}/>
      <text x="208" y="148" fill="var(--shq-color-accent-solid)" font-size="10" font-weight="700" ${MONO}>1-STEP FLIP</text>

      <rect x="292" y="24" width="268" height="72" rx="11" ${PANEL}/>
      <text x="310" y="48" fill="var(--shq-color-fg-muted)" font-size="11" font-weight="600" ${MONO}>products_2026_12_15</text>
      <text x="310" y="72" fill="var(--shq-color-fg-soft)" font-size="10.5" ${SANS}>Previous release kept on disk for rollback</text>

      <rect x="292" y="114" width="268" height="72" rx="11" ${ACCENT_BOX}/>
      <text x="310" y="138" fill="var(--shq-color-accent-soft-ink)" font-size="11.5" font-weight="700" ${MONO}>products_2026_12_16</text>
      <text x="310" y="162" fill="var(--shq-color-fg)" font-size="10.5" ${SANS}>New release built on disk beside live index</text>

      <path d="M560 150 L604 108" ${LINE}/>

      <rect x="604" y="42" width="200" height="126" rx="12" ${CARD}/>
      <text x="620" y="68" fill="var(--shq-color-success)" font-size="10.5" font-weight="700" ${MONO}>ZERO DOWNTIME</text>
      <text x="620" y="96" fill="var(--shq-color-fg)" font-size="12" font-weight="600" ${SANS}>Instant cutover</text>
      <text x="620" y="118" fill="var(--shq-color-fg-muted)" font-size="11" ${SANS}>Every client sees the</text>
      <text x="620" y="135" fill="var(--shq-color-fg-muted)" font-size="11" ${SANS}>new index atomically.</text>
    `,
  },

  'live-writes': {
    eyebrow: 'Crash-safe WAL + memtable + tombstone bitmap',
    title: 'Real-time upserts and deletes without locking readers',
    caption: 'Every acknowledged write is durable in the write-ahead log and immediately searchable from the in-memory segment before flushing to immutable disk files.',
    ariaLabel: 'Diagram showing live writes appending to WAL and memtable, deletes marking a tombstone bitmap, and background flush to immutable segments',
    viewBox: '0 0 820 215',
    svgInner: `
      <rect x="16" y="48" width="166" height="118" rx="12" ${CARD}/>
      <text x="32" y="74" fill="var(--shq-color-accent-solid)" font-size="10.5" font-weight="700" ${MONO}>LIVE MUTATIONS</text>
      <text x="32" y="102" fill="var(--shq-color-fg)" font-size="11" ${MONO}>UPSERT doc</text>
      <text x="32" y="124" fill="var(--shq-color-fg-muted)" font-size="11" ${MONO}>DELETE id</text>
      <text x="32" y="148" fill="var(--shq-color-success)" font-size="10" ${SANS}>No reader lock</text>

      <path d="M182 88 L234 64" ${LINE}/>
      <path d="M182 118 L234 146" ${LINE}/>

      <rect x="234" y="24" width="234" height="76" rx="11" ${ACCENT_BOX}/>
      <text x="250" y="48" fill="var(--shq-color-accent-soft-ink)" font-size="10.5" font-weight="700" ${MONO}>WRITE-AHEAD LOG (WAL)</text>
      <text x="250" y="72" fill="var(--shq-color-fg)" font-size="11" ${SANS}>Durable fsync before HTTP ACK</text>

      <rect x="234" y="114" width="234" height="76" rx="11" ${CARD}/>
      <text x="250" y="138" fill="var(--shq-color-accent-solid)" font-size="10.5" font-weight="700" ${MONO}>MEMTABLE + TOMBSTONES</text>
      <text x="250" y="162" fill="var(--shq-color-fg-muted)" font-size="11" ${SANS}>Searchable immediately; deletes in bitmap</text>

      <path d="M468 152 L526 112" ${LINE}/>

      <rect x="526" y="36" width="278" height="142" rx="12" ${CARD}/>
      <text x="544" y="62" fill="var(--shq-color-success)" font-size="10.5" font-weight="700" ${MONO}>FLUSH &amp; COMPACT</text>
      <rect x="544" y="78" width="242" height="36" rx="7" ${PANEL}/>
      <text x="556" y="100" fill="var(--shq-color-fg)" font-size="11" ${MONO}>Immutable .zseg segments</text>
      <rect x="544" y="124" width="242" height="36" rx="7" ${PANEL}/>
      <text x="556" y="146" fill="var(--shq-color-fg-muted)" font-size="10.5" ${SANS}>Crash replay recovers WAL tail cleanly</text>
    `,
  },

  'snapshots-and-backups': {
    eyebrow: 'Zero-copy POSIX hard links -> S3 / GCS / Spaces',
    title: 'Instant point-in-time snapshots uploaded at idle I/O priority',
    caption: 'Because .zseg segments are immutable, snapshots are instant hard links consuming zero extra disk space until segments merge, then sync incrementally off-box.',
    ariaLabel: 'Diagram showing live immutable segments hard-linked into a snapshot directory and uploaded incrementally to encrypted object storage',
    viewBox: '0 0 820 210',
    svgInner: `
      <rect x="16" y="28" width="218" height="154" rx="12" ${CARD}/>
      <text x="32" y="54" fill="var(--shq-color-accent-solid)" font-size="10.5" font-weight="700" ${MONO}>LIVE DATA DIR</text>
      <rect x="32" y="70" width="186" height="28" rx="6" ${PANEL}/><text x="44" y="88" fill="var(--shq-color-fg)" font-size="11" ${MONO}>seg_01.zseg</text>
      <rect x="32" y="104" width="186" height="28" rx="6" ${PANEL}/><text x="44" y="122" fill="var(--shq-color-fg)" font-size="11" ${MONO}>seg_02.zseg</text>
      <rect x="32" y="138" width="186" height="28" rx="6" ${PANEL}/><text x="44" y="156" fill="var(--shq-color-fg)" font-size="11" ${MONO}>manifest.json</text>

      <path d="M234 105 L286 105" ${LINE}/>
      <text x="238" y="92" fill="var(--shq-color-accent-solid)" font-size="9.5" font-weight="700" ${MONO}>hardlink</text>

      <rect x="286" y="38" width="222" height="134" rx="12" ${ACCENT_BOX}/>
      <text x="302" y="64" fill="var(--shq-color-accent-soft-ink)" font-size="10.5" font-weight="700" ${MONO}>SNAPSHOT VIEW</text>
      <text x="302" y="94" fill="var(--shq-color-fg)" font-size="12" font-weight="600" ${SANS}>Zero copy · no pause</text>
      <text x="302" y="118" fill="var(--shq-color-fg-muted)" font-size="10.5" ${SANS}>Shares identical inodes</text>
      <text x="302" y="136" fill="var(--shq-color-fg-muted)" font-size="10.5" ${SANS}>while live writes continue</text>

      <path d="M508 105 L560 105" ${LINE} stroke-dasharray="4 3"/>

      <rect x="560" y="28" width="244" height="154" rx="12" ${CARD}/>
      <text x="578" y="54" fill="var(--shq-color-success)" font-size="10.5" font-weight="700" ${MONO}>OBJECT STORAGE</text>
      <text x="578" y="84" fill="var(--shq-color-fg)" font-size="12.5" font-weight="700" ${SANS}>S3 · GCS · Spaces</text>
      <text x="578" y="108" fill="var(--shq-color-fg-muted)" font-size="10.5" ${SANS}>• Incremental segment sync</text>
      <text x="578" y="128" fill="var(--shq-color-fg-muted)" font-size="10.5" ${SANS}>• Idle I/O upload priority</text>
      <text x="578" y="148" fill="var(--shq-color-fg-muted)" font-size="10.5" ${SANS}>• Rehearsed restore drills</text>
    `,
  },

  deadlines: {
    eyebrow: 'Per-request time budgets + admission control',
    title: 'Bounded tail latency that returns best hits so far, never an empty timeout',
    caption: 'Every request checks its deadline as it ranks. If the budget expires under spike load, the engine returns partial results cleanly flagged with partial: true.',
    ariaLabel: 'Diagram showing admission control, result cache, per-request deadline progress bar, and clean partial result return',
    viewBox: '0 0 820 205',
    svgInner: `
      <rect x="16" y="34" width="184" height="136" rx="12" ${CARD}/>
      <text x="32" y="60" fill="var(--shq-color-accent-solid)" font-size="10.5" font-weight="700" ${MONO}>ADMISSION + CACHE</text>
      <rect x="32" y="76" width="152" height="32" rx="7" ${ACCENT_BOX}/><text x="44" y="96" fill="var(--shq-color-accent-soft-ink)" font-size="11" ${SANS}>Result cache hit</text>
      <rect x="32" y="118" width="152" height="34" rx="7" ${PANEL}/><text x="44" y="139" fill="var(--shq-color-fg-muted)" font-size="10.5" ${SANS}>Concurrency gate</text>

      <path d="M200 102 L244 102" ${LINE}/>

      <rect x="244" y="26" width="336" height="152" rx="12" ${CARD}/>
      <text x="262" y="52" fill="var(--shq-color-accent-solid)" font-size="10.5" font-weight="700" ${MONO}>REQUEST DEADLINE BUDGET</text>
      <rect x="262" y="74" width="300" height="24" rx="12" ${PANEL}/>
      <rect x="262" y="74" width="224" height="24" rx="12" ${SOLID_BOX}/>
      <line x1="486" y1="64" x2="486" y2="110" stroke="#f59e0b" stroke-width="2" stroke-dasharray="3 2"/>
      <text x="276" y="90" fill="#fff" font-size="10.5" font-weight="600" ${MONO}>ranked top blocks</text>
      <text x="494" y="90" fill="#d97706" font-size="10" font-weight="700" ${MONO}>deadline</text>
      <text x="262" y="134" fill="var(--shq-color-fg)" font-size="11.5" ${SANS}>Ranker checks clock between posting blocks</text>
      <text x="262" y="156" fill="var(--shq-color-fg-muted)" font-size="10.5" ${SANS}>Stops gracefully instead of stalling workers</text>

      <path d="M580 102 L620 102" ${LINE}/>

      <rect x="620" y="34" width="184" height="136" rx="12" ${ACCENT_BOX}/>
      <text x="636" y="60" fill="var(--shq-color-accent-soft-ink)" font-size="10.5" font-weight="700" ${MONO}>SAFE RESPONSE</text>
      <text x="636" y="92" fill="var(--shq-color-fg)" font-size="12" font-weight="700" ${MONO}>"partial": true</text>
      <text x="636" y="118" fill="var(--shq-color-fg-muted)" font-size="11" ${SANS}>Best hits found so far</text>
      <text x="636" y="138" fill="var(--shq-color-success)" font-size="10.5" font-weight="600" ${SANS}>Never an empty error</text>
    `,
  },

  // ── APIS (4) ────────────────────────────────────────────────────────────────
  'typesense-api': {
    eyebrow: 'Drop-in Typesense protocol layer',
    title: 'Keep your official Typesense client by swapping host and key only',
    caption: 'Collections, multi_search, aliases, synonyms, curation, presets, and scoped keys translate directly onto zig-search.',
    ariaLabel: 'Diagram showing an official Typesense client connecting through the SearchHQ Typesense protocol adapter to the zig-search core engine',
    viewBox: '0 0 820 200',
    svgInner: `
      <rect x="16" y="36" width="218" height="128" rx="12" ${CARD}/>
      <text x="32" y="62" fill="var(--shq-color-accent-solid)" font-size="10.5" font-weight="700" ${MONO}>YOUR APP</text>
      <text x="32" y="92" fill="var(--shq-color-fg)" font-size="13" font-weight="700" ${SANS}>Typesense SDK</text>
      <text x="32" y="114" fill="var(--shq-color-fg-muted)" font-size="10.5" ${MONO}>X-TYPESENSE-API-KEY</text>
      <text x="32" y="136" fill="var(--shq-color-fg-soft)" font-size="10.5" ${SANS}>No application rewrite</text>

      <path d="M234 100 L286 100" ${LINE}/>

      <rect x="286" y="24" width="256" height="152" rx="12" ${ACCENT_BOX}/>
      <text x="304" y="50" fill="var(--shq-color-accent-soft-ink)" font-size="10.5" font-weight="700" ${MONO}>TYPESENSE ADAPTER</text>
      <text x="304" y="78" fill="var(--shq-color-fg)" font-size="11" ${MONO}>/collections · /import</text>
      <text x="304" y="100" fill="var(--shq-color-fg)" font-size="11" ${MONO}>/documents/search · /multi_search</text>
      <text x="304" y="122" fill="var(--shq-color-fg)" font-size="11" ${MONO}>/aliases · /synonyms · /overrides</text>
      <text x="304" y="148" fill="var(--shq-color-accent-soft-ink)" font-size="10" ${SANS}>Verified by Stacks driver contract suite</text>

      <path d="M542 100 L590 100" ${LINE}/>

      <rect x="590" y="36" width="214" height="128" rx="12" ${SOLID_BOX}/>
      <text x="608" y="64" fill="#fb923c" font-size="10.5" font-weight="600" ${MONO}>CORE ENGINE</text>
      <text x="608" y="94" fill="#fff" font-size="16" font-weight="700" ${SANS}>zig-search</text>
      <text x="608" y="120" fill="#d4d4d8" font-size="11" ${SANS}>On-disk mmap segments</text>
      <text x="608" y="140" fill="#d4d4d8" font-size="11" ${SANS}>+ FST + HNSW vectors</text>
    `,
  },

  'meilisearch-api': {
    eyebrow: 'Drop-in Meilisearch protocol layer',
    title: 'Indexes, async tasks, ranking rules, and tenant tokens out of the box',
    caption: 'Your Meilisearch SDK sends the same index, settings, task polling, and search calls straight into zig-search.',
    ariaLabel: 'Diagram showing an official Meilisearch SDK connecting through the SearchHQ Meilisearch adapter and async task queue to zig-search',
    viewBox: '0 0 820 200',
    svgInner: `
      <rect x="16" y="36" width="218" height="128" rx="12" ${CARD}/>
      <text x="32" y="62" fill="var(--shq-color-accent-solid)" font-size="10.5" font-weight="700" ${MONO}>YOUR APP</text>
      <text x="32" y="92" fill="var(--shq-color-fg)" font-size="13" font-weight="700" ${SANS}>Meilisearch SDK</text>
      <text x="32" y="114" fill="var(--shq-color-fg-muted)" font-size="10.5" ${MONO}>Authorization: Bearer ...</text>
      <text x="32" y="136" fill="var(--shq-color-fg-soft)" font-size="10.5" ${SANS}>Same index &amp; task flow</text>

      <path d="M234 100 L286 100" ${LINE}/>

      <rect x="286" y="24" width="256" height="152" rx="12" ${ACCENT_BOX}/>
      <text x="304" y="50" fill="var(--shq-color-accent-soft-ink)" font-size="10.5" font-weight="700" ${MONO}>MEILISEARCH ADAPTER</text>
      <text x="304" y="78" fill="var(--shq-color-fg)" font-size="11" ${MONO}>/indexes · /documents · /settings</text>
      <text x="304" y="100" fill="var(--shq-color-fg)" font-size="11" ${MONO}>/tasks (async write queue)</text>
      <text x="304" y="122" fill="var(--shq-color-fg)" font-size="11" ${MONO}>/multi-search · tenant tokens</text>
      <text x="304" y="148" fill="var(--shq-color-accent-soft-ink)" font-size="10" ${SANS}>Maps rankingRules to core pipeline</text>

      <path d="M542 100 L590 100" ${LINE}/>

      <rect x="590" y="36" width="214" height="128" rx="12" ${SOLID_BOX}/>
      <text x="608" y="64" fill="#fb923c" font-size="10.5" font-weight="600" ${MONO}>CORE ENGINE</text>
      <text x="608" y="94" fill="#fff" font-size="16" font-weight="700" ${SANS}>zig-search</text>
      <text x="608" y="120" fill="#d4d4d8" font-size="11" ${SANS}>On-disk mmap segments</text>
      <text x="608" y="140" fill="#d4d4d8" font-size="11" ${SANS}>+ FST + HNSW vectors</text>
    `,
  },

  'native-api': {
    eyebrow: 'Zero-copy JSON + per-core event loops',
    title: 'Direct access to every engine capability through one unified API',
    caption: 'Native endpoints expose deadlines, partial flags, hybrid RRF, namespaces, and quotas directly on one event loop per CPU core.',
    ariaLabel: 'Diagram showing native HTTP requests entering per-core zig-http event loops and zero-copy JSON parser into full-text, vector, and namespace engines',
    viewBox: '0 0 820 205',
    svgInner: `
      <rect x="16" y="28" width="224" height="148" rx="12" ${CARD}/>
      <text x="32" y="54" fill="var(--shq-color-accent-solid)" font-size="10.5" font-weight="700" ${MONO}>ZIG-HTTP SERVER</text>
      <rect x="32" y="70" width="192" height="28" rx="6" ${ACCENT_BOX}/><text x="44" y="88" fill="var(--shq-color-accent-soft-ink)" font-size="11" ${MONO}>Core 0 · event loop</text>
      <rect x="32" y="104" width="192" height="28" rx="6" ${ACCENT_BOX}/><text x="44" y="122" fill="var(--shq-color-accent-soft-ink)" font-size="11" ${MONO}>Core 1 · event loop</text>
      <rect x="32" y="138" width="192" height="26" rx="6" ${PANEL}/><text x="44" y="155" fill="var(--shq-color-fg-muted)" font-size="10.5" ${MONO}>Core N · zero-copy JSON</text>

      <path d="M240 102 L292 102" ${LINE}/>

      <rect x="292" y="34" width="512" height="136" rx="12" ${CARD}/>
      <text x="310" y="60" fill="var(--shq-color-accent-solid)" font-size="10.5" font-weight="700" ${MONO}>UNIFIED /v1 CAPABILITIES</text>
      <rect x="310" y="76" width="148" height="74" rx="8" ${PANEL}/>
      <text x="322" y="98" fill="var(--shq-color-fg)" font-size="11.5" font-weight="700" ${SANS}>Search + Hybrid</text>
      <text x="322" y="118" fill="var(--shq-color-fg-muted)" font-size="10" ${MONO}>deadlines + partial</text>
      <text x="322" y="134" fill="var(--shq-color-fg-muted)" font-size="10" ${MONO}>facets + geo</text>

      <rect x="472" y="76" width="148" height="74" rx="8" ${PANEL}/>
      <text x="484" y="98" fill="var(--shq-color-fg)" font-size="11.5" font-weight="700" ${SANS}>Multi-Tenancy</text>
      <text x="484" y="118" fill="var(--shq-color-fg-muted)" font-size="10" ${MONO}>namespaces</text>
      <text x="484" y="134" fill="var(--shq-color-fg-muted)" font-size="10" ${MONO}>quotas + rate limits</text>

      <rect x="634" y="76" width="152" height="74" rx="8" ${ACCENT_BOX}/>
      <text x="646" y="98" fill="var(--shq-color-accent-soft-ink)" font-size="11.5" font-weight="700" ${SANS}>Ops &amp; Replication</text>
      <text x="646" y="118" fill="var(--shq-color-fg)" font-size="10" ${MONO}>/v1/collections/…</text>
      <text x="646" y="134" fill="var(--shq-color-fg)" font-size="10" ${MONO}>/manifest + /files</text>
    `,
  },

  embedded: {
    eyebrow: 'In-process library: Zig + C ABI + Bun FFI',
    title: 'Run the identical engine inside your app with no network server',
    caption: 'Develop, run tests, or ship desktop/edge apps with the exact same .zseg disk format via Zig import, stable C ABI, or Bun FFI.',
    ariaLabel: 'Diagram showing Zig module, C ABI header, and Bun FFI calling zig-search in-process with the same .zseg index format as hosted clusters',
    viewBox: '0 0 820 210',
    svgInner: `
      <rect x="16" y="24" width="246" height="162" rx="12" ${CARD}/>
      <text x="34" y="50" fill="var(--shq-color-accent-solid)" font-size="10.5" font-weight="700" ${MONO}>THREE WAYS TO EMBED</text>
      <rect x="34" y="66" width="210" height="32" rx="7" ${ACCENT_BOX}/><text x="46" y="86" fill="var(--shq-color-accent-soft-ink)" font-size="11" font-weight="600" ${MONO}>@import("search")  Zig</text>
      <rect x="34" y="106" width="210" height="32" rx="7" ${PANEL}/><text x="46" y="126" fill="var(--shq-color-fg)" font-size="11" ${MONO}>include/zig_search.h  C ABI</text>
      <rect x="34" y="146" width="210" height="28" rx="7" ${PANEL}/><text x="46" y="164" fill="var(--shq-color-fg)" font-size="11" ${MONO}>Bun FFI · Stacks driver</text>

      <path d="M262 105 L314 105" ${LINE}/>

      <rect x="314" y="34" width="224" height="142" rx="12" ${SOLID_BOX}/>
      <text x="332" y="62" fill="#fb923c" font-size="10.5" font-weight="600" ${MONO}>IN-PROCESS STATIC LIB</text>
      <text x="332" y="92" fill="#fff" font-size="15" font-weight="700" ${SANS}>libzig-search</text>
      <text x="332" y="118" fill="#d4d4d8" font-size="11" ${SANS}>Zero network hop</text>
      <text x="332" y="138" fill="#d4d4d8" font-size="11" ${SANS}>Zero separate daemon</text>

      <path d="M538 105 L584 105" ${LINE}/>

      <rect x="584" y="34" width="220" height="142" rx="12" ${CARD}/>
      <text x="600" y="60" fill="var(--shq-color-success)" font-size="10.5" font-weight="700" ${MONO}>SHARED DISK FORMAT</text>
      <text x="600" y="92" fill="var(--shq-color-fg)" font-size="12.5" font-weight="700" ${MONO}>*.zseg + WAL</text>
      <text x="600" y="118" fill="var(--shq-color-fg-muted)" font-size="11" ${SANS}>Identical files locally</text>
      <text x="600" y="136" fill="var(--shq-color-fg-muted)" font-size="11" ${SANS}>and on cloud clusters</text>
    `,
  },

  // ── PLATFORM (6) ────────────────────────────────────────────────────────────
  'shared-pool': {
    eyebrow: 'Engine-native multi-tenant isolation',
    title: 'Instant isolated namespaces enforced inside zig-search itself',
    caption: 'Sign up and start searching immediately. Per-project namespaces, quotas, and rate limiters run natively inside the search nodes with no Bun proxy hop.',
    ariaLabel: 'Diagram showing multiple tenant projects isolated into separate namespaces with independent keys and rate limiters on the shared pool',
    viewBox: '0 0 820 210',
    svgInner: `
      <rect x="16" y="28" width="184" height="154" rx="12" ${CARD}/>
      <text x="32" y="54" fill="var(--shq-color-accent-solid)" font-size="10.5" font-weight="700" ${MONO}>DIRECT CLIENTS</text>
      <rect x="32" y="72" width="152" height="28" rx="6" ${PANEL}/><text x="44" y="90" fill="var(--shq-color-fg)" font-size="11" ${SANS}>App A (Browser)</text>
      <rect x="32" y="108" width="152" height="28" rx="6" ${PANEL}/><text x="44" y="126" fill="var(--shq-color-fg)" font-size="11" ${SANS}>App B (API)</text>
      <rect x="32" y="144" width="152" height="26" rx="6" ${PANEL}/><text x="44" y="161" fill="var(--shq-color-fg)" font-size="11" ${SANS}>App C (Mobile)</text>

      <path d="M200 86 L264 68" ${LINE}/>
      <path d="M200 122 L264 114" ${LINE}/>
      <path d="M200 157 L264 160" ${LINE}/>

      <rect x="264" y="20" width="540" height="170" rx="12" ${CARD}/>
      <text x="282" y="44" fill="var(--shq-color-accent-solid)" font-size="10.5" font-weight="700" ${MONO}>SEARCHHQ SHARED POOL NODE (ENGINE-ENFORCED ISOLATION)</text>

      ${[
        ['Namespace A', 'keys + doc cap + rate limit', 56, true],
        ['Namespace B', 'keys + doc cap + rate limit', 100, false],
        ['Namespace C', 'keys + doc cap + rate limit', 144, false],
      ].map(([title, sub, y, hi]) => `
        <rect x="282" y="${y}" width="326" height="36" rx="8" ${hi ? ACCENT_BOX : PANEL}/>
        <text x="296" y="${Number(y) + 22}" fill="var(--shq-color-fg)" font-size="11.5" font-weight="700" ${MONO}>${title}</text>
        <text x="412" y="${Number(y) + 22}" fill="var(--shq-color-fg-muted)" font-size="10" ${SANS}>${sub}</text>
      `).join('')}

      <rect x="624" y="56" width="164" height="124" rx="10" ${PANEL}/>
      <text x="638" y="82" fill="var(--shq-color-success)" font-size="10.5" font-weight="700" ${MONO}>NOISY NEIGHBOR</text>
      <text x="638" y="102" fill="var(--shq-color-fg)" font-size="12" font-weight="600" ${SANS}>Protected</text>
      <text x="638" y="124" fill="var(--shq-color-fg-muted)" font-size="10.5" ${SANS}>Quotas and counters</text>
      <text x="638" y="140" fill="var(--shq-color-fg-muted)" font-size="10.5" ${SANS}>enforced per project.</text>
    `,
  },

  'dedicated-clusters': {
    eyebrow: 'Multi-cloud BYOC provisioning via ts-cloud + Pantry',
    title: 'Kernel-tuned NVMe clusters provisioned straight into your own cloud',
    caption: 'Pick AWS Graviton, Hetzner, Google Cloud, or DigitalOcean. SearchHQ tunes Linux mmap/THP/BBR, mounts XFS NVMe, configures HTTP/3 TLS, and keeps data in your VPC.',
    ariaLabel: 'Diagram showing ts-cloud and Pantry provisioning kernel-tuned multi-AZ zig-search nodes into AWS, Hetzner, GCP, or DigitalOcean',
    viewBox: '0 0 820 215',
    svgInner: `
      <rect x="16" y="34" width="212" height="146" rx="12" ${SOLID_BOX}/>
      <text x="34" y="60" fill="#fb923c" font-size="10" font-weight="600" ${MONO}>TS-CLOUD + PANTRY</text>
      <text x="34" y="88" fill="#fff" font-size="15" font-weight="700" ${SANS}>Automated Provisioner</text>
      <text x="34" y="114" fill="#d4d4d8" font-size="10.5" ${SANS}>• Linux mmap + BBR + THP</text>
      <text x="34" y="134" fill="#d4d4d8" font-size="10.5" ${SANS}>• XFS NVMe + noatime</text>
      <text x="34" y="154" fill="#d4d4d8" font-size="10.5" ${SANS}>• Scoped IAM · 0 markup</text>

      <path d="M228 107 L278 107" ${LINE}/>

      <rect x="278" y="20" width="526" height="175" rx="12" ${CARD}/>
      <text x="296" y="44" fill="var(--shq-color-accent-solid)" font-size="10.5" font-weight="700" ${MONO}>YOUR CLOUD ACCOUNT (AWS · HETZNER · GCP · DIGITALOCEAN)</text>

      <rect x="296" y="60" width="232" height="118" rx="10" ${ACCENT_BOX}/>
      <text x="312" y="84" fill="var(--shq-color-accent-soft-ink)" font-size="11" font-weight="700" ${MONO}>PRIMARY WRITER (AZ-A)</text>
      <text x="312" y="108" fill="var(--shq-color-fg)" font-size="11" ${SANS}>zig-search · hardened systemd</text>
      <text x="312" y="128" fill="var(--shq-color-fg-muted)" font-size="10.5" ${SANS}>rpx / Caddy HTTP/3 + Zstd</text>
      <text x="312" y="148" fill="var(--shq-color-fg-muted)" font-size="10.5" ${SANS}>Idle-IO snapshots -&gt; S3/GCS</text>

      <rect x="546" y="60" width="240" height="54" rx="9" ${PANEL}/>
      <text x="562" y="84" fill="var(--shq-color-fg)" font-size="11" font-weight="600" ${MONO}>READ REPLICA (AZ-B)</text>
      <text x="562" y="102" fill="var(--shq-color-fg-muted)" font-size="10" ${SANS}>Private VPC segment sync</text>

      <rect x="546" y="124" width="240" height="54" rx="9" ${PANEL}/>
      <text x="562" y="148" fill="var(--shq-color-fg)" font-size="11" font-weight="600" ${MONO}>STATUS + AUTO TLS</text>
      <text x="562" y="166" fill="var(--shq-color-fg-muted)" font-size="10" ${SANS}>Per-cluster DNS + health probes</text>
    `,
  },

  'api-keys': {
    eyebrow: 'Hash-only storage + overlap rotation',
    title: 'Least-privilege keys for browsers, servers, and tenant tokens',
    caption: 'Every key is hashed before storage, restricted by action, collection, origin, or IP range, and rotated with a configurable overlap window.',
    ariaLabel: 'Diagram showing admin, search-only, and scoped API keys with SHA-256 hash storage, overlap rotation, and audit logging',
    viewBox: '0 0 820 210',
    svgInner: `
      ${[
        ['Admin key', 'Full server control · IP restricted', 24, true],
        ['Search-only key', 'Safe in browser · Origin restricted', 82, false],
        ['Scoped key', 'Chosen actions + collections', 140, false],
      ].map(([title, sub, y, hi]) => `
        <rect x="16" y="${y}" width="256" height="48" rx="10" ${hi ? ACCENT_BOX : CARD}/>
        <text x="32" y="${Number(y) + 21}" fill="var(--shq-color-fg)" font-size="12" font-weight="700" ${SANS}>${title}</text>
        <text x="32" y="${Number(y) + 38}" fill="var(--shq-color-fg-muted)" font-size="10" ${MONO}>${sub}</text>
        <path d="M272 ${Number(y) + 24} L326 105" ${LINE}/>
      `).join('')}

      <rect x="326" y="34" width="224" height="142" rx="12" ${CARD}/>
      <text x="344" y="60" fill="var(--shq-color-accent-solid)" font-size="10.5" font-weight="700" ${MONO}>ROTATION OVERLAP</text>
      <rect x="344" y="80" width="140" height="18" rx="4" ${PANEL}/><text x="352" y="93" fill="var(--shq-color-fg-muted)" font-size="9.5" ${MONO}>old key (draining)</text>
      <rect x="394" y="106" width="140" height="18" rx="4" ${SOLID_BOX}/><text x="404" y="119" fill="#fff" font-size="9.5" ${MONO}>new key (active)</text>
      <text x="344" y="152" fill="var(--shq-color-fg-soft)" font-size="10.5" ${SANS}>Zero-downtime secret rotation</text>

      <path d="M550 105 L592 105" ${LINE}/>

      <rect x="592" y="34" width="212" height="142" rx="12" ${ACCENT_BOX}/>
      <text x="608" y="60" fill="var(--shq-color-accent-soft-ink)" font-size="10.5" font-weight="700" ${MONO}>HASH-ONLY + AUDIT</text>
      <text x="608" y="92" fill="var(--shq-color-fg)" font-size="11.5" font-weight="600" ${SANS}>Shown once on create</text>
      <text x="608" y="114" fill="var(--shq-color-fg-muted)" font-size="10.5" ${SANS}>Per-key rate limiters</text>
      <text x="608" y="134" fill="var(--shq-color-fg-muted)" font-size="10.5" ${SANS}>Append-only audit trail</text>
    `,
  },

  'replicas-and-failover': {
    eyebrow: 'Multi-writer Raft quorum + segment shipping',
    title: 'Multi-AZ Raft consensus with automatic failover and follower write forwarding',
    caption: 'Every Raft voter serves search reads locally, forwards writes to the leader, and persists CRC32-verified log entries over the private VPC. Single-writer read-replica mode is also available.',
    ariaLabel: 'Diagram showing a three-node multi-AZ Raft consensus cluster with leader election, private VPC AppendEntries replication, follower write forwarding, and CRC32 durable log persistence',
    viewBox: '0 0 820 220',
    svgInner: `
      <rect x="16" y="42" width="224" height="136" rx="12" ${SOLID_BOX}/>
      <text x="34" y="68" fill="#fb923c" font-size="10.5" font-weight="600" ${MONO}>RAFT LEADER · NODE 1 (AZ-A)</text>
      <text x="34" y="98" fill="#fff" font-size="14" font-weight="700" ${SANS}>Quorum Writes + Reads</text>
      <text x="34" y="124" fill="#d4d4d8" font-size="10.5" ${MONO}>/v1/raft/append · raft.bin</text>
      <text x="34" y="150" fill="#fb923c" font-size="10" ${SANS}>Private VPC mesh only</text>

      <path d="M240 84 L310 58" ${LINE}/>
      <path d="M240 136 L310 162" ${LINE}/>

      <rect x="310" y="22" width="234" height="76" rx="11" ${ACCENT_BOX}/>
      <text x="326" y="46" fill="var(--shq-color-accent-soft-ink)" font-size="11" font-weight="700" ${MONO}>RAFT VOTER · NODE 2 (AZ-B)</text>
      <text x="326" y="68" fill="var(--shq-color-fg)" font-size="10.5" ${SANS}>Local reads · forwards writes</text>
      <text x="326" y="86" fill="var(--shq-color-fg-muted)" font-size="9.5" ${MONO}>CRC32 log · auto-election ready</text>

      <rect x="310" y="122" width="234" height="76" rx="11" ${CARD}/>
      <text x="326" y="146" fill="var(--shq-color-fg)" font-size="11" font-weight="700" ${MONO}>RAFT VOTER · NODE 3 (AZ-C)</text>
      <text x="326" y="168" fill="var(--shq-color-fg-muted)" font-size="10.5" ${SANS}>Local reads · forwards writes</text>
      <text x="326" y="186" fill="var(--shq-color-fg-muted)" font-size="9.5" ${MONO}>CRC32 log · auto-election ready</text>

      <path d="M544 60 L592 102" ${MUTED_LINE} stroke-dasharray="4 3"/>
      <path d="M544 160 L592 118" ${MUTED_LINE} stroke-dasharray="4 3"/>

      <rect x="592" y="34" width="212" height="152" rx="12" ${CARD}/>
      <text x="608" y="60" fill="var(--shq-color-success)" font-size="10.5" font-weight="700" ${MONO}>QUORUM SAFETY</text>
      <text x="608" y="88" fill="var(--shq-color-fg)" font-size="12" font-weight="700" ${SANS}>Zero split-brain</text>
      <text x="608" y="110" fill="var(--shq-color-fg-muted)" font-size="10.5" ${SANS}>Majority commit required</text>
      <text x="608" y="127" fill="var(--shq-color-fg-muted)" font-size="10.5" ${SANS}>for every write; leader</text>
      <text x="608" y="144" fill="var(--shq-color-fg-muted)" font-size="10.5" ${SANS}>election runs automatically</text>
      <text x="608" y="161" fill="var(--shq-color-fg-muted)" font-size="10.5" ${SANS}>if any AZ goes offline.</text>
    `,
  },

  'teams-and-projects': {
    eyebrow: 'Workspace RBAC + append-only audit trail',
    title: 'Separate environments by project and enforce roles on every route',
    caption: 'A team organizes projects and keys behind a single permission matrix checked by both the API and dashboard, recording every change in an immutable audit log.',
    ariaLabel: 'Diagram showing team workspace containing projects, role-based access control matrix, and append-only audit log',
    viewBox: '0 0 820 205',
    svgInner: `
      <rect x="16" y="34" width="206" height="136" rx="12" ${ACCENT_BOX}/>
      <text x="32" y="60" fill="var(--shq-color-accent-soft-ink)" font-size="10.5" font-weight="700" ${MONO}>TEAM WORKSPACE</text>
      <rect x="32" y="76" width="174" height="32" rx="7" ${CARD}/><text x="44" y="96" fill="var(--shq-color-fg)" font-size="11" ${MONO}>proj / storefront</text>
      <rect x="32" y="116" width="174" height="32" rx="7" ${CARD}/><text x="44" y="136" fill="var(--shq-color-fg-muted)" font-size="11" ${MONO}>proj / staging</text>

      <path d="M222 102 L268 102" ${LINE}/>

      <rect x="268" y="24" width="268" height="156" rx="12" ${CARD}/>
      <text x="284" y="50" fill="var(--shq-color-accent-solid)" font-size="10.5" font-weight="700" ${MONO}>ONE PERMISSION MATRIX</text>
      <text x="284" y="78" fill="var(--shq-color-fg)" font-size="11" ${MONO}>Owner   billing + members + keys</text>
      <text x="284" y="102" fill="var(--shq-color-fg)" font-size="11" ${MONO}>Admin   clusters + audit + keys</text>
      <text x="284" y="126" fill="var(--shq-color-fg-muted)" font-size="11" ${MONO}>Member  projects + keys</text>
      <text x="284" y="150" fill="var(--shq-color-fg-soft)" font-size="11" ${MONO}>Viewer  read-only access</text>

      <path d="M536 102 L580 102" ${LINE}/>

      <rect x="580" y="34" width="224" height="136" rx="12" ${CARD}/>
      <text x="596" y="60" fill="var(--shq-color-success)" font-size="10.5" font-weight="700" ${MONO}>APPEND-ONLY AUDIT</text>
      <text x="596" y="90" fill="var(--shq-color-fg)" font-size="11" ${MONO}>key.rotated · actor</text>
      <text x="596" y="112" fill="var(--shq-color-fg-muted)" font-size="11" ${MONO}>cluster.resized · actor</text>
      <text x="596" y="134" fill="var(--shq-color-fg-soft)" font-size="10.5" ${SANS}>Immutable history per team</text>
    `,
  },

  analytics: {
    eyebrow: 'Engine-native query & latency telemetry',
    title: 'Spot top queries, zero-result gaps, and latency trends live',
    caption: 'The engine maintains lightweight per-project counters that feed your dashboard with top searches, no-hit queries to fix with synonyms, and quota visibility.',
    ariaLabel: 'Diagram showing search analytics dashboard panels for top queries, zero-result gaps, and latency trendline',
    viewBox: '0 0 820 210',
    svgInner: `
      <rect x="16" y="24" width="246" height="162" rx="12" ${CARD}/>
      <text x="32" y="50" fill="var(--shq-color-accent-solid)" font-size="10.5" font-weight="700" ${MONO}>TOP QUERIES</text>
      <text x="32" y="80" fill="var(--shq-color-fg)" font-size="11" ${MONO}>running shoes</text>
      <rect x="32" y="88" width="194" height="8" rx="4" ${SOLID_BOX}/>
      <text x="32" y="118" fill="var(--shq-color-fg)" font-size="11" ${MONO}>trail jacket</text>
      <rect x="32" y="126" width="142" height="8" rx="4" fill="var(--shq-color-accent-solid)" opacity="0.72"/>
      <text x="32" y="156" fill="var(--shq-color-fg-muted)" font-size="11" ${MONO}>wool socks</text>
      <rect x="32" y="164" width="96" height="8" rx="4" fill="var(--shq-color-accent-solid)" opacity="0.45"/>

      <rect x="282" y="24" width="252" height="162" rx="12" ${CARD}/>
      <text x="298" y="50" fill="#d97706" font-size="10.5" font-weight="700" ${MONO}>ZERO-RESULT GAPS</text>
      <rect x="298" y="68" width="220" height="30" rx="7" fill="rgba(245,158,11,0.12)" stroke="#f59e0b" stroke-width="1"/>
      <text x="310" y="87" fill="var(--shq-color-fg)" font-size="11" ${MONO}>"kicks" -&gt; add synonym</text>
      <rect x="298" y="106" width="220" height="30" rx="7" ${PANEL}/>
      <text x="310" y="125" fill="var(--shq-color-fg-muted)" font-size="11" ${MONO}>"goretex" -&gt; add synonym</text>
      <text x="298" y="164" fill="var(--shq-color-fg-soft)" font-size="10.5" ${SANS}>Fix dead-end searches in one click</text>

      <rect x="554" y="24" width="250" height="162" rx="12" ${ACCENT_BOX}/>
      <text x="570" y="50" fill="var(--shq-color-accent-soft-ink)" font-size="10.5" font-weight="700" ${MONO}>LATENCY TREND</text>
      <polyline points="574,146 606,136 638,140 670,118 702,122 734,104 766,108 786,96" fill="none" stroke="var(--shq-color-accent-solid)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="786" cy="96" r="4.5" ${SOLID_BOX}/>
      <text x="570" y="168" fill="var(--shq-color-fg-muted)" font-size="10.5" ${SANS}>Per-project telemetry &amp; plan usage</text>
    `,
  },

  'web-component': {
    eyebrow: 'Framework-agnostic Custom Elements v1',
    title: 'Shadow DOM search modal and inline widget built with Stacks',
    caption: 'Load one hosted ES module or install @searchhq/elements. The custom element isolates styling in Shadow DOM, opens its command palette in the browser top layer, and talks straight to zig-search.',
    ariaLabel: 'Diagram showing host apps loading @searchhq/elements custom elements with Shadow DOM and top-layer dialog connecting directly to Native, Typesense, or Meilisearch APIs',
    viewBox: '0 0 820 210',
    svgInner: `
      <rect x="16" y="26" width="214" height="158" rx="12" ${CARD}/>
      <text x="32" y="52" fill="var(--shq-color-fg-muted)" font-size="10.5" font-weight="700" ${MONO}>ANY HOST SITE</text>
      <rect x="32" y="68" width="182" height="26" rx="6" ${PANEL}/><text x="44" y="85" fill="var(--shq-color-fg)" font-size="11" ${MONO}>HTML · Stacks · Astro</text>
      <rect x="32" y="102" width="182" height="26" rx="6" ${PANEL}/><text x="44" y="119" fill="var(--shq-color-fg)" font-size="11" ${MONO}>React · Vue · Svelte</text>
      <text x="32" y="158" fill="var(--shq-color-fg-soft)" font-size="10.5" ${SANS}>Zero framework dependency</text>

      <path d="M230 105 L268 105" ${LINE}/>

      <rect x="268" y="20" width="276" height="170" rx="12" ${SOLID_BOX}/>
      <text x="286" y="46" fill="#fb923c" font-size="10.5" font-weight="700" ${MONO}>@SEARCHHQ/ELEMENTS</text>
      <text x="286" y="72" fill="#ffffff" font-size="14" font-weight="700" ${MONO}>&lt;searchhq-search&gt;</text>
      <text x="286" y="96" fill="#d4d4d8" font-size="11" ${MONO}>&lt;searchhq-search-box&gt;</text>
      <rect x="286" y="114" width="240" height="26" rx="6" fill="#27272a" stroke="#3f3f46" stroke-width="1"/>
      <text x="298" y="131" fill="#e4e4e7" font-size="10.5" ${MONO}>Shadow DOM + Top-Layer dialog</text>
      <text x="286" y="166" fill="#a1a1aa" font-size="10.5" ${SANS}>Emits searchhq:select &amp; searchhq:results</text>

      <path d="M544 105 L582 105" ${LINE}/>

      <rect x="582" y="26" width="222" height="158" rx="12" ${ACCENT_BOX}/>
      <text x="598" y="52" fill="var(--shq-color-accent-soft-ink)" font-size="10.5" font-weight="700" ${MONO}>DIRECT ENGINE API</text>
      <rect x="598" y="68" width="190" height="26" rx="6" ${PANEL}/><text x="610" y="85" fill="var(--shq-color-fg)" font-size="11" ${MONO}>Native v1 · Scoped key</text>
      <rect x="598" y="102" width="190" height="26" rx="6" ${PANEL}/><text x="610" y="119" fill="var(--shq-color-fg)" font-size="11" ${MONO}>Typesense · Meilisearch</text>
      <text x="598" y="158" fill="var(--shq-color-success)" font-size="10.5" font-weight="600" ${MONO}>Direct TLS · No proxy hop</text>
    `,
  },
}

export function getFeatureDiagram(slug: string): FeatureDiagramSpec | null {
  return featureDiagrams[slug] ?? null
}
