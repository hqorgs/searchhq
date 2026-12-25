import { connectGuide, dashboardGuides, searchGuides } from './docsGuides'
import { ENGINE_COMMIT, ENGINE_ZIG } from './quickstart'
import { webhookEvents } from './webhookEvents'

/** The groups the docs are listed in, in this order. */
export const docCategories = ['Getting Started', 'APIs', 'Engine', 'Dashboard', 'Cloud & HA', 'SDKs'] as const

export interface DocSection {
  heading: string
  /** Text with `code` and [links](/docs) in it, as a table's cells have. */
  body: string
  table?: { columns: string[], rows: string[][] }
  codeLabel?: string
  code?: string
}

export interface DocPage {
  slug: string
  title: string
  category: typeof docCategories[number]
  summary: string
  sections: DocSection[]
}

/**
 * Every request here is sent to a real zig-search by
 * tests/feature/docs-samples.test.ts, in order, page by page. A sample is one
 * or more requests, each a request line, headers, a blank line and a body.
 * `$SEARCHHQ_ADMIN_KEY` and `$SEARCHHQ_SEARCH_KEY` are project keys;
 * `$ZIG_SEARCH_ADMIN_KEY` is the root key of a node the reader runs.
 */
export const docPages: DocPage[] = [
  {
    slug: 'quickstart',
    title: 'Quickstart',
    category: 'Getting Started',
    summary: 'Sign up, make two keys, index a few documents, search them, and put search on your site.',
    sections: [
      {
        heading: '1. Create an account and two API keys',
        body: 'Signing up creates your team and a first project with its own space on the shared pool. Open the link in the verification email, because keys can only be made once your address is verified. Then open API keys in the dashboard and make two: an admin key, which stays on your server and is `$SEARCHHQ_ADMIN_KEY` below, and a search-only key, which may be in a web page and is `$SEARCHHQ_SEARCH_KEY`. Every request goes to `https://pool.searchhq.org`.',
      },
      {
        heading: '2. Create a collection with stemming and index documents',
        body: 'Define searchable text fields, optional multi-language stemming, typed columns (int, float, keyword, geo) and vector indexes in one PUT request, then stream newline-delimited JSON documents.',
        codeLabel: 'Native HTTP API',
        code: `PUT /v1/collections/products
Authorization: Bearer $SEARCHHQ_ADMIN_KEY

{"fields":["title","description"],"text":{"stem":"en"},"columns":[{"name":"category","type":"keyword"},{"name":"price","type":"float"}]}

POST /v1/collections/products/documents
Authorization: Bearer $SEARCHHQ_ADMIN_KEY
Content-Type: application/x-ndjson

{"id":"1","title":"Trail Running Shoes","description":"Lightweight waterproof shoe","category":"footwear","price":139,"url":"/products/trail-running-shoes"}`,
      },
      {
        heading: '3. Search with typo tolerance, stemming and filters',
        body: 'Query the collection over GET or POST with filters, facets, sorting and per-request deadlines. Filters, facets and sorting use columns; `facets` and `sort` take a comma-separated list, and a leading `-` sorts descending. Send the key as a bearer token or in `X-API-Key`.',
        codeLabel: 'Search request',
        code: `POST /v1/collections/products/search
Authorization: Bearer $SEARCHHQ_SEARCH_KEY

{"q":"tril run shoe","filter":"category = footwear AND price <= 150","facets":"category","typos":1}`,
      },
      {
        heading: '4. Put search on your site',
        body: 'Paste this where the search button should be, with your search-only key. It opens with Command or Ctrl K, finds as visitors type and leads to each document\'s `url`. The [web component page](/docs/web-component) lists every attribute.',
        codeLabel: 'HTML',
        code: `<script type="module" src="https://searchhq.org/searchhq-elements.js"></script>

<searchhq-search
  endpoint="https://pool.searchhq.org"
  collection="products"
  api-key="searchhq_pk_your_search_only_key"
></searchhq-search>`,
      },
    ],
  },
  {
    slug: 'pantry-and-cli',
    title: 'Run zig-search yourself',
    category: 'Getting Started',
    summary: 'Build the open-source zig-search server, run it on your own machine, or start it in GitHub Actions.',
    sections: [
      {
        heading: 'Build and start a local server',
        body: 'zig-search is one binary with no runtime dependencies, for Linux and macOS. Building it needs the Zig version named in its `build.zig.zon`, which `pantry install` fetches. The server refuses to start without an admin key; pick any value for local work. Stemming is a setting of each collection, not of the server.',
        codeLabel: 'Shell',
        code: `git clone https://github.com/zig-utils/zig-search
cd zig-search
pantry install
zig build -Doptimize=fast

ZIG_SEARCH_ADMIN_KEY=local-root-key ./zig-out/bin/zig-search serve ./data --port 8108 --cache-mb 256`,
      },
      {
        heading: 'Let browsers search it',
        body: 'A node answers requests from web pages only when it is told which sites may ask. List their origins, separated by commas, or use `*` for any site. Browsers get the search-only key, never the admin key.',
        codeLabel: 'Shell',
        code: `ZIG_SEARCH_ADMIN_KEY=local-root-key ./zig-out/bin/zig-search serve ./data --port 8108 \\
  --cors-origins https://example.com,https://docs.example.com`,
      },
      {
        heading: 'Use zig-search in GitHub Actions',
        body: 'Build a pinned commit in the job, cache the binary under that commit, and start it in the background. The last step waits until it answers. Name a newer commit when you want one, with the Zig version its `build.zig.zon` asks for.',
        codeLabel: '.github/workflows/ci.yml',
        code: `env:
  ZIG_SEARCH_REF: ${ENGINE_COMMIT}

steps:
  - id: engine
    uses: actions/cache@v6
    with:
      path: ~/zig-search/zig-out/bin
      key: zig-search-\${{ runner.os }}-\${{ env.ZIG_SEARCH_REF }}
  - if: steps.engine.outputs.cache-hit != 'true'
    uses: mlugg/setup-zig@v2
    with:
      version: ${ENGINE_ZIG}
  - if: steps.engine.outputs.cache-hit != 'true'
    run: |
      git clone https://github.com/zig-utils/zig-search ~/zig-search
      cd ~/zig-search
      git checkout "$ZIG_SEARCH_REF"
      zig build -Doptimize=fast -Dcpu=x86_64_v2
  - env:
      ZIG_SEARCH_ADMIN_KEY: ci-root-key
    run: |
      ~/zig-search/zig-out/bin/zig-search serve /tmp/search --port 8108 &
      curl -fs --retry 50 --retry-delay 1 --retry-connrefused http://127.0.0.1:8108/health`,
      },
    ],
  },
  {
    slug: 'native-api',
    title: 'Native HTTP API',
    category: 'APIs',
    summary: 'Switch to a new release of your data in one step, and take snapshots of a node you run.',
    sections: [
      {
        heading: 'Collections and atomic alias swaps',
        body: 'Build a new release into a versioned collection alongside the live one on disk, then switch an alias in a single atomic operation with zero dropped requests.',
        codeLabel: 'Atomic alias switch',
        code: `PUT /v1/aliases/streets
Authorization: Bearer $SEARCHHQ_ADMIN_KEY

{"collection":"streets_v2026_12"}`,
      },
      {
        heading: 'Hard-link snapshots and segment replication',
        body: 'On a node you run, the root key takes an instantaneous hard-link snapshot, or streams immutable segment files from a primary writer to read replicas. `path` is a name, not a path: the snapshot is written to `.snapshots/<namespace>/<name>/<collection>` in the data directory, so one name can hold every collection of a namespace. On the shared pool, snapshots are ours to take.',
        codeLabel: 'Zero-copy snapshot',
        code: `POST /v1/collections/streets/snapshot
Authorization: Bearer $ZIG_SEARCH_ADMIN_KEY

{"path":"streets-2026-12-17"}`,
      },
    ],
  },
  {
    slug: 'typesense-compatibility',
    title: 'Typesense-compatible API',
    category: 'APIs',
    summary: 'Point an existing Typesense client or Stacks Typesense driver directly at SearchHQ.',
    sections: [
      {
        heading: 'Drop-in client configuration',
        body: 'zig-search implements Typesense collections (including stem and locale field flags), JSONL import, search, multi_search, aliases, API keys, HMAC scoped keys, synonym sets, curation sets and search presets. The admin key belongs on your server; give a browser the search-only key.',
        codeLabel: 'TypeScript · Typesense SDK',
        code: `const client = new Typesense.Client({
  nodes: [{ host: 'pool.searchhq.org', port: 443, protocol: 'https' }],
  apiKey: process.env.SEARCHHQ_ADMIN_KEY,
})`,
      },
    ],
  },
  {
    slug: 'meilisearch-compatibility',
    title: 'Meilisearch-compatible API',
    category: 'APIs',
    summary: 'Run the official Meilisearch JS SDK or Stacks Meilisearch driver unchanged against zig-search.',
    sections: [
      {
        heading: 'Indexes, settings, stemming, highlights and JWT tenant tokens',
        body: 'Supports schemaless document discovery, partial PUT merges, all 15 settings endpoints (including localizedAttributes for multi-language stemming), _formatted match highlighting, federated multi-search, async task status polling and HS256 JWT tenant tokens.',
        codeLabel: 'TypeScript · Meilisearch SDK',
        code: `import { Meilisearch } from 'meilisearch'

const client = new Meilisearch({
  host: 'https://pool.searchhq.org',
  apiKey: process.env.SEARCHHQ_ADMIN_KEY,
})

await client.index('articles').updateLocalizedAttributes([
  { locales: ['eng'], attributePatterns: ['title', 'body'] },
])`,
      },
    ],
  },
  ...searchGuides,
  {
    slug: 'stemming-and-analysis',
    title: 'Stemming and text analysis',
    category: 'Engine',
    summary: 'Zero-allocation Porter2 English and Romance/Germanic stemmers, Unicode folding, CJK bigrams and custom separators.',
    sections: [
      {
        heading: 'Supported stemmers and persistence',
        body: 'zig-search runs stemming in-place with zero heap allocations for English (Porter2/Snowball: en), French (fr), German (de), Spanish (es), Portuguese (pt), Italian (it) and Dutch (nl). Numeric tokens and SKUs are preserved verbatim. The stemmer setting is stored in each segment footer and collection MANIFEST.',
        codeLabel: 'Native API · Per-collection stemmer',
        code: `PUT /v1/collections/docs
Authorization: Bearer $SEARCHHQ_ADMIN_KEY

{
  "fields": ["title", "body"],
  "text": { "stem": "en", "split": "punctuation" }
}`,
      },
      {
        heading: 'Typesense & Meilisearch stemming mapping',
        body: 'In the Typesense API, set `"stem": true` and `"locale": "en"` (or fr/de/es/pt/it/nl) on any string field. In the Meilisearch API, configure `localizedAttributes` (`[{"locales":["eng"],"attributePatterns":["*"]}]`).',
        codeLabel: 'Typesense field schema',
        code: `POST /collections
X-TYPESENSE-API-KEY: $SEARCHHQ_ADMIN_KEY

{
  "name": "articles",
  "fields": [
    { "name": "title", "type": "string", "stem": true, "locale": "en" }
  ]
}`,
      },
    ],
  },
  {
    slug: 'vectors-and-hybrid',
    title: 'Vector and hybrid search',
    category: 'Engine',
    summary: 'Memory-mapped int8 and binary HNSW graphs with bitmap-filtered kNN and Reciprocal Rank Fusion.',
    sections: [
      {
        heading: 'Defining a vector field and running hybrid queries',
        body: 'Attach one or more vector fields to any collection. zig-search quantizes float32 vectors to int8 (with cosine unit-sphere renormalization) or 1-bit binary, maps the graph directly from disk, and fuses lexical + kNN rankings with RRF. A search with `q` and `vector` is hybrid; leave `q` empty to rank by the vector alone.',
        codeLabel: 'Hybrid RRF search',
        code: `PUT /v1/collections/guides
Authorization: Bearer $SEARCHHQ_ADMIN_KEY

{
  "fields": ["title"],
  "columns": [{ "name": "lang", "type": "keyword" }],
  "vectors": [{ "name": "embedding", "dims": 4, "metric": "cosine" }]
}

POST /v1/collections/guides/documents
Authorization: Bearer $SEARCHHQ_ADMIN_KEY

{ "id": "1", "title": "How memory mapped search works", "lang": "en", "embedding": [0.1, -0.4, 0.9, 0.1] }

POST /v1/collections/guides/search
Authorization: Bearer $SEARCHHQ_SEARCH_KEY

{
  "q": "memory mapped search",
  "vector": { "field": "embedding", "values": [0.12, -0.44, 0.88, 0.05], "k": 20 },
  "hybrid": { "rrf_k": 60 },
  "filter": "lang = en"
}`,
      },
    ],
  },
  ...dashboardGuides,
  {
    slug: 'audit-log',
    title: 'Audit log export and webhooks',
    category: 'Dashboard',
    summary: 'Download who changed what in your team as CSV, or have audit entries, limit warnings and invoices posted to your own systems.',
    sections: [
      {
        heading: 'Download it as CSV',
        body: 'Owners and admins can export the audit log from its page in the dashboard. The file holds every entry the filters on the page match, newest first, with times in UTC. Text that a spreadsheet would run as a formula starts with an apostrophe.',
      },
      {
        heading: 'Receive entries as they happen',
        body: 'Add an HTTPS address under the audit log and choose what it gets. Each new audit entry is posted there as JSON within about a minute, one request for each entry. Answer with any 2xx status within ten seconds. Anything else is tried again, up to eight times with growing pauses, and after 30 failures in a row the address is switched off. Entries wait while every address is off. The same entry can arrive twice and a retried one can arrive late, so use `data.id` to skip repeats and to put them in order.',
        codeLabel: 'JSON · One entry',
        code: `{
  "type": "audit.entry",
  "data": {
    "id": 1284,
    "action": "api_key.rotated",
    "description": "Rotated an API key",
    "actor": { "user_id": 7, "name": "Ada Lovelace", "causer": "User:7" },
    "target": { "type": "ApiKey", "id": 31 },
    "properties": { "name": "Production", "type": "search" },
    "changes": null,
    "ip_address": "203.0.113.7",
    "request_id": "5d0f6c1e-6f0b-4f0c-9a55-0a4f5d3f8a11",
    "created_at": "2026-12-23T09:30:00.000Z"
  }
}`,
      },
      {
        heading: 'Limits and invoices',
        body: 'The same address can also be told when you near a limit and when a month closes into an invoice. These are signed and tried again like audit entries, but one that happens while the address is switched off is not sent later.',
        table: {
          columns: ['`type`', 'When', 'In `data`'],
          rows: [
            ['`usage.limit`', webhookEvents['usage.limit'].description, '`percent`, `limit` (`searches` or `spend_cap`), `reached`, `message`, `searches`, `period_end`'],
            ['`documents.limit`', webhookEvents['documents.limit'].description, '`percent`, `project`, `documents`, `max_documents`'],
            ['`invoice.closed`', webhookEvents['invoice.closed'].description, '`id`, `period_start`, `period_end`, `plan`, `currency`, `total_cents`, `line_items`'],
          ],
        },
      },
      {
        heading: 'Check the signature',
        body: 'The `X-Signature` header holds the time the request was signed and an HMAC-SHA256 of that time, a dot and the raw body. Check it before you read the body, with the secret shown when you added the address. After you rotate the secret, requests carry a signature from both the old and the new one for a day.',
        codeLabel: 'TypeScript · Node.js or Bun',
        code: `import { createHmac, timingSafeEqual } from 'node:crypto'

export function isFromSearchHQ(rawBody: string, signature: string, secret: string): boolean {
  const parts = signature.split(',').map(part => part.trim().split('='))
  const time = parts.find(([name]) => name === 't')?.[1]
  // Refuse anything signed more than five minutes ago.
  if (!time || !(Math.abs(Date.now() / 1000 - Number(time)) < 300))
    return false
  const expected = createHmac('sha256', secret).update(time + '.' + rawBody).digest('hex')
  return parts.some(([name, value = '']) =>
    name === 'v1' && value.length === expected.length && timingSafeEqual(Buffer.from(value), Buffer.from(expected)))
}`,
      },
    ],
  },
  {
    slug: 'raft-and-clustering',
    title: 'Clusters with Raft (experimental)',
    category: 'Cloud & HA',
    summary: 'Run three or five zig-search nodes that keep the same data and choose a leader by themselves.',
    sections: [
      {
        heading: 'What to know first',
        body: 'Clustering is new in zig-search and still an experiment. It is tested with three nodes on one machine, not yet over separate machines, slow networks or power cuts. Do not put data in a cluster that you could not load again. A single node with snapshots does not have these limits.',
      },
      {
        heading: 'Start three nodes',
        body: 'Give every node an empty data directory, the same version, the same admin key and the same `--raft-peers`, and a `--raft-node-id` of its own. The nodes send each other the admin key and all documents over plain HTTP, so keep them on a private network and close `/v1/raft/` to the outside at your proxy. Each node keeps its vote and its log in the data directory, in `raft.meta`, `raft-<number>.log` and `raft.applied`. Never empty the directory of a node that is still in the list.',
        codeLabel: 'Shell · Node 1 of 3',
        code: `ZIG_SEARCH_ADMIN_KEY=$ZIG_SEARCH_ADMIN_KEY zig-search serve /mnt/zig-search-data \\
  --host 0.0.0.0 --port 8108 \\
  --raft-node-id 1 \\
  --raft-peers 1=http://10.42.0.10:8108,2=http://10.42.0.11:8108,3=http://10.42.0.12:8108`,
      },
      {
        heading: 'Writing to a cluster',
        body: 'Write with the native API, to any node: a follower passes the write on to the leader. The answer comes once most nodes have it on disk. One write can be 32 MB less 64 KB at most. `503` with `no_leader` means nothing was written, and `503` with `unconfirmed` that it may have been; sending the same documents again is safe in both cases. The Typesense and Meilisearch APIs can search a cluster but not write to it: a write answers `501`.',
      },
      {
        heading: 'See how it is doing',
        body: 'Every node says who leads, the current term and how far it has come. A node that cannot keep up answers `/ready` with `503`. Followers answer searches a moment behind the leader.',
        codeLabel: 'On the private network',
        code: `GET /v1/raft/status
Authorization: Bearer $ZIG_SEARCH_ADMIN_KEY`,
      },
    ],
  },
  {
    slug: 'byoc-cloud-provisioning',
    title: 'Dedicated clusters in your own cloud',
    category: 'Cloud & HA',
    summary: 'What a cluster plan for AWS, Hetzner, Google Cloud or DigitalOcean contains, and how to run it.',
    sections: [
      {
        heading: 'SearchHQ plans, you run',
        body: 'Create a cluster in the dashboard to get its plan: the machines and disks for the size and region you chose, the steps to set them up, and an IAM policy with only the permissions those steps need. SearchHQ does not create or change machines in your account, and never asks for your cloud credentials. Dedicated clusters need a paid plan.',
      },
      {
        heading: 'The settings a plan uses',
        body: 'Each plan sets `vm.max_map_count=262144`, `vm.swappiness=1`, BBR TCP congestion control, `THP=madvise`, XFS `noatime` formatting with `none` I/O scheduler and 64 KB read-ahead, hardened systemd (`MemorySwapMax=0`, `OOMScoreAdjust=-500`, `LimitNOFILE=262144`), HTTP/3 + Zstd TLS termination, a default-deny host firewall and snapshots to object storage at idle I/O priority.',
      },
    ],
  },
  {
    slug: 'embedded-bun-ffi',
    title: 'Embedded mode (Bun FFI and Stacks)',
    category: 'SDKs',
    summary: 'Run zig-search directly in-process via C ABI + Bun FFI with no server daemon required.',
    sections: [
      {
        heading: 'Stacks zig-search driver in embedded mode',
        body: 'Set SEARCH_ENGINE_DRIVER=zig-search, ZIG_SEARCH_MODE=embedded and ZIG_SEARCH_DATA_DIR=./storage/search in `.env` to open collections directly on disk inside your Bun process.',
        codeLabel: 'TypeScript · Stacks ORM / Search',
        code: `import { useZigSearch } from '@stacksjs/search-engine'

const search = await useZigSearch()
await search.addDocuments('posts', [{ id: '1', title: 'Zero-server search' }])
const { hits } = await search.search('posts', { q: 'zero server' })`,
      },
    ],
  },
  connectGuide,
  {
    slug: 'web-component',
    title: 'Embeddable Web Components (searchhq-elements)',
    category: 'SDKs',
    summary: 'Drop <searchhq-search> (Cmd+K modal) or <searchhq-search-box> (inline widget) into any HTML, Stacks, React, Vue, Svelte or Astro app.',
    sections: [
      {
        heading: 'Two-line CDN embed with immutable SRI manifest',
        body: 'SearchHQ builds and hosts @searchhq/elements using Stacks native web-component compilation. Load the stable ES module from https://searchhq.org/searchhq-elements.js (or inspect /elements/manifest.json for SHA-384 integrity and CSP style hashes) and drop <searchhq-search> anywhere in your header. Because it uses the native HTML Top-Layer <dialog>.showModal(), its full-viewport backdrop never clips inside sticky blurred navbars.',
        codeLabel: 'HTML · Any site or docs framework',
        code: `<script type="module" src="https://searchhq.org/searchhq-elements.js"></script>

<searchhq-search
  endpoint="https://pool.searchhq.org"
  collection="docs"
  protocol="native"
  api-key="searchhq_pk_your_search_only_key"
  shortcut="k"
  theme="auto"
></searchhq-search>`,
      },
      {
        heading: 'Filter results and let visitors narrow them',
        body: '`filter` applies to every search, written the way the chosen protocol writes filters: `category = shoes` for native and Meilisearch, `category:=shoes` for Typesense. `facets` lists the columns visitors can narrow by. After a search, the most common values of each appear with their counts, and choosing one narrows the results. Several values of one column show results with any of them; values of different columns must all match. Each column a visitor narrows by takes one more search, which counts its other values. `limit` sets how many results are shown, and `results-href` is the address of your own search page, linked as "See all results" when there are more.',
        codeLabel: 'HTML · Filters and facets',
        code: `<searchhq-search-box
  endpoint="https://pool.searchhq.org"
  collection="products"
  protocol="native"
  api-key="searchhq_pk_your_search_only_key"
  filter="in_stock = true AND price < 200"
  facets="category,brand"
  limit="8"
  results-href="/search"
></searchhq-search-box>`,
      },
      {
        heading: 'Every attribute',
        body: 'The second column says which element takes it: the box is `<searchhq-search-box>`, the palette is `<searchhq-search>`. `labels` changes the words the widget shows by itself, for example `{"noResults":"Keine Treffer für %s","seeAll":"Alle Ergebnisse"}`. The names are `search`, `clear`, `close`, `suggested`, `try`, `recentSearches`, `recent`, `clearRecent`, `narrowBy`, `resultList`, `oneResult`, `results`, `noResults`, `noResultsHelp`, `seeAll`, `error` and `hints`, and `%s` stands for the query, the field or the number. To change colors, set the CSS properties `--shq-accent`, `--shq-panel`, `--shq-surface`, `--shq-fg` and `--shq-radius`.',
        table: {
          columns: ['Attribute', 'On', 'What it does'],
          rows: [
            ['`endpoint`', 'both', 'The host to search, or a full search address'],
            ['`collection`', 'both', 'What to search'],
            ['`api-key`', 'both', 'A search-only key, or a scoped key with the Typesense protocol'],
            ['`protocol`', 'both', '`native`, `typesense`, `meilisearch`, or `auto` to tell from the endpoint'],
            ['`title-field`', 'both', 'The field shown as a result\'s title. Without it, `title`, `name` or `heading`'],
            ['`subtitle-field`', 'both', 'The field shown below the title. Without it, `subtitle`, `description`, `excerpt` or `body`'],
            ['`url-field`', 'both', 'The field with the address a result leads to. Without it, `url`, `href`, `path` or `permalink`'],
            ['`category-field`', 'both', 'The field shown as a label. Without it, `category`, `type`, `section` or `group`'],
            ['`query-by`', 'both', 'Comma-separated fields to search, for the Typesense protocol. Without it, the title field and the `subtitle-field` you name. The collection must have each of them'],
            ['`typos`', 'both', 'How many typos a word may have, 0 to 2; 1 unless you say otherwise. With Meilisearch this is a setting of the index (`typoTolerance`), so it has no effect here'],
            ['`filter`', 'both', 'Applied to every search, written the way the protocol writes filters'],
            ['`facets`', 'both', 'Comma-separated fields visitors can narrow the results by'],
            ['`limit`', 'both', 'How many results to show, 6 unless you say otherwise and 100 at most'],
            ['`results-href`', 'both', 'Your own search page, which gets the words in `?q=`. "See all results" leads there, and so does Enter in the box while no result is listed'],
            ['`analytics`', 'both', 'Count what visitors search for and open, for your Analytics page'],
            ['`items`', 'both', 'Your own entries to list beside the results, as JSON'],
            ['`suggestions`', 'both', 'Comma-separated searches to offer'],
            ['`labels`', 'both', 'The widget\'s own words in another language, as JSON'],
            ['`placeholder`', 'both', 'The text in the empty search field'],
            ['`theme`', 'both', '`auto`, `light` or `dark`'],
            ['`show-timing`', 'both', 'Show how long the engine took'],
            ['`hide-branding`', 'both', 'Leave out "Powered by SearchHQ"'],
            ['`label`', 'box', 'The search field\'s accessible name'],
            ['`aria-label`', 'palette', 'The accessible name of the button and the dialog'],
            ['`shortcut`', 'palette', 'A letter for Command or Ctrl, `/`, or `none`'],
            ['`button-label`', 'palette', 'The text on the button'],
            ['`hide-trigger`', 'palette', 'No button: open it with the shortcut or its `open()` method'],
            ['`fallback-href`', 'palette', 'Where results without an address lead'],
            ['`no-history`', 'palette', 'Do not keep recent searches in the visitor\'s browser'],
          ],
        },
      },
      {
        heading: 'See what visitors search for',
        body: `Add \`analytics\` to the element, and the Analytics page of your dashboard shows what visitors searched for, what found nothing and which results they opened. It is off unless you add it. A search counts once its results have been on screen for two seconds or one of them was opened, so half-typed words do not. We keep counts for each day, for 90 days, and nothing about the visitor: no cookie, no IP address. Searches with an email address in them are not kept. It needs a search-only key, not a scoped one. If your site has a content security policy, allow \`https://searchhq.org\` in \`connect-src\`.`,
        codeLabel: 'HTML · Count searches',
        code: `<searchhq-search-box
  endpoint="https://pool.searchhq.org"
  collection="products"
  protocol="native"
  api-key="searchhq_pk_your_search_only_key"
  analytics
></searchhq-search-box>`,
      },
      {
        heading: 'Limit what each visitor can find',
        body: 'A `filter` in the page is a default, not protection: anyone can read the key and search without it. When visitors must only see their own documents, sign a scoped key on your server for each of them and put it in `api-key`. It carries its filter with it, and the engine applies that filter to every search. `key_id` names the key that signed it, so the engine finds that key at once. Scoped keys work with `protocol="typesense"` only. Sign them with a search-only key, because the engine gives a scoped key no more rights than the key that signed it.',
        codeLabel: 'TypeScript · On your server',
        code: `import { createHash, createHmac } from 'node:crypto'

export function scopedKey(searchKey: string, filter: string): string {
  const keyId = createHash('sha256').update(searchKey).digest('hex').slice(0, 12)
  const rules = JSON.stringify({ key_id: keyId, filter_by: filter })
  const signature = createHmac('sha256', searchKey).update(rules).digest('base64')
  return Buffer.from(signature + searchKey.slice(0, 4) + rules).toString('base64')
}

// scopedKey(process.env.SEARCHHQ_SEARCH_KEY, 'customer_id:=42')`,
      },
      {
        heading: 'Handle selection events',
        body: 'Both <searchhq-search> and <searchhq-search-box> emit composed searchhq:select, searchhq:results and searchhq:error custom events, support Native, Typesense and Meilisearch protocols, and auto-sync with host dark mode. A failed search also writes the reason, and what to check, to the browser console. `typos` (0 to 2) works with the native and Typesense protocols; with Meilisearch it is a setting of the index.',
        codeLabel: 'TypeScript · Custom Events + Theming',
        code: `const palette = document.querySelector('searchhq-search')
palette?.addEventListener('searchhq:select', (event) => {
  const { item, query } = (event as CustomEvent).detail
  console.log('Selected:', item.title, 'for query:', query)
})`,
      },
    ],
  },
]

/** Where a section is on its page: `/docs/<slug>#<this>`. */
export function docSectionId(heading: string): string {
  return heading.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}

export function findDocPage(slug: string): DocPage | undefined {
  return docPages.find(doc => doc.slug === slug)
}
