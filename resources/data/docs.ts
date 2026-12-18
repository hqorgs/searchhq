export interface DocPage {
  slug: string
  title: string
  category: 'Getting Started' | 'APIs' | 'Engine' | 'Cloud & HA' | 'SDKs'
  summary: string
  sections: Array<{ heading: string, body: string, codeLabel?: string, code?: string }>
}

export const docPages: DocPage[] = [
  {
    slug: 'quickstart',
    title: 'Quickstart',
    category: 'Getting Started',
    summary: 'Sign up, get an instant shared-pool namespace, index JSONL documents and run your first search.',
    sections: [
      {
        heading: '1. Create an account and API key',
        body: 'Signing up creates your personal team, a default project and an isolated namespace on the shared zig-search pool automatically. Open Dashboard -> API keys to mint an admin key for indexing and a search-only key for browsers.',
      },
      {
        heading: '2. Create a collection with stemming and index documents',
        body: 'Define searchable text fields, optional multi-language stemming, typed columns (int, float, keyword, geo) and vector indexes in one PUT request, then stream newline-delimited JSON documents.',
        codeLabel: 'Native HTTP API',
        code: `PUT /v1/collections/products
Authorization: Bearer $SEARCHHQ_ADMIN_KEY

{"fields":["title","description"],"text":{"stem":"en"},"columns":[{"name":"category","type":"keyword"},{"name":"price","type":"float"}]}

POST /v1/collections/products/documents
Content-Type: application/x-ndjson

{"id":"1","title":"Trail Running Shoes","description":"Lightweight waterproof shoe","category":"footwear","price":139}`,
      },
      {
        heading: '3. Search with typo tolerance, stemming and filters',
        body: 'Query the collection over GET or POST with filters, facets, sorting and per-request deadlines.',
        codeLabel: 'Search request',
        code: `POST /v1/collections/products/search
Authorization: Bearer $SEARCHHQ_SEARCH_KEY

{"q":"tril run shoe","filter":"category = footwear AND price <= 150","facets":["category"],"typos":1}`,
      },
    ],
  },
  {
    slug: 'pantry-and-cli',
    title: 'Pantry and CLI',
    category: 'Getting Started',
    summary: 'Install zig-search with Pantry, run local background services, or attach zig-search to GitHub Actions CI.',
    sections: [
      {
        heading: 'Install and run locally with Pantry',
        body: 'Pantry ships prebuilt zig-search binaries for macOS (arm64/x86_64) and Linux (arm64/x86_64) as well as a managed background service.',
        codeLabel: 'Shell',
        code: `pantry install zig-search
pantry services start zig-search

# Or run directly with stemming and Raft options:
zig-search serve ./data --port 8108 --stem en --cache-mb 256`,
      },
      {
        heading: 'Use zig-search in GitHub Actions via Pantry Action',
        body: 'Start a clean zig-search instance as a native service inside CI workflows with zero Docker pull overhead.',
        codeLabel: '.github/workflows/ci.yml',
        code: `- uses: pantry-pm/pantry@main
  with:
    services: zig-search@0.1.1`,
      },
    ],
  },
  {
    slug: 'native-api',
    title: 'Native HTTP API',
    category: 'APIs',
    summary: 'Complete reference for zig-search v1 collections, documents, search, aliases, snapshots and namespaces.',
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
        body: 'Trigger an instantaneous hard-link snapshot or stream immutable segment files from a primary writer to read replicas.',
        codeLabel: 'Zero-copy snapshot',
        code: `POST /v1/collections/streets/snapshot
{"path":"/backups/streets-2026-12-17"}`,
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
        body: 'zig-search implements Typesense collections (including stem and locale field flags), JSONL import, search, multi_search, aliases, API keys, HMAC scoped keys, synonyms, curation overrides and search presets.',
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
  "text": { "stem": "en", "split": true }
}`,
      },
      {
        heading: 'Typesense & Meilisearch stemming mapping',
        body: 'In the Typesense API, set `"stem": true` and `"locale": "en"` (or fr/de/es/pt/it/nl) on any string field. In the Meilisearch API, configure `localizedAttributes` (`[{"locales":["eng"],"attributePatterns":["*"]}]`).',
        codeLabel: 'Typesense field schema',
        code: `POST /collections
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
        body: 'Attach one or more vector fields to any collection. zig-search quantizes float32 vectors to int8 (with cosine unit-sphere renormalization) or 1-bit binary, maps the graph directly from disk, and fuses lexical + kNN rankings with RRF.',
        codeLabel: 'Hybrid RRF search',
        code: `POST /v1/collections/articles/search
{
  "q": "memory mapped search",
  "hybrid": { "field": "embedding", "values": [0.12, -0.44, 0.88, 0.05], "k": 20, "rrf_k": 60 },
  "filter": "lang = en"
}`,
      },
    ],
  },
  {
    slug: 'raft-and-clustering',
    title: 'Multi-writer Raft consensus and HA',
    category: 'Cloud & HA',
    summary: 'Run 3- or 5-node multi-AZ Raft clusters with automatic leader election, follower write forwarding and CRC32 durable logs.',
    sections: [
      {
        heading: 'Starting a 3-node Raft quorum',
        body: 'Pass `--raft-node-id` and `--raft-peers` on each voting node over your private VPC network. Every voter persists term, vote and replicated log entries atomically to a CRC32-verified `raft.bin` file. Public reverse proxies (`rpx` and `caddy`) block `/v1/raft/*` outside the private CIDR.',
        codeLabel: 'Node 1 of 3',
        code: `zig-search serve /mnt/zig-search-data \\
  --host 0.0.0.0 --port 8108 \\
  --raft-node-id 1 \\
  --raft-peers 1=http://10.42.0.10:8108,2=http://10.42.0.11:8108,3=http://10.42.0.12:8108`,
      },
      {
        heading: 'Inspecting Raft status and follower write forwarding',
        body: 'Query `GET /v1/raft/status` over the private VPC to inspect current term, role, commit index and quorum state. Writes sent to a follower return `409` with `leader_url` or forward transparently to the leader.',
        codeLabel: 'Private VPC health check',
        code: `GET /v1/raft/status
Authorization: Bearer $ZIG_SEARCH_ADMIN_KEY

{"node_id":1,"role":"leader","term":4,"commit_index":1280,"quorum":2}`,
      },
    ],
  },
  {
    slug: 'byoc-cloud-provisioning',
    title: 'BYOC cloud provisioning (ts-cloud)',
    category: 'Cloud & HA',
    summary: 'How SearchHQ provisions kernel-tuned AWS Graviton, Hetzner, GCP and DigitalOcean clusters directly into your account.',
    sections: [
      {
        heading: 'Linux mmap, NVMe XFS and hardened systemd defaults',
        body: 'Every BYOC cluster provisioned by ts-cloud applies `vm.max_map_count=262144`, `vm.swappiness=1`, BBR TCP congestion control, `THP=madvise`, XFS `noatime` formatting with `none` I/O scheduler and 64 KB read-ahead, hardened systemd (`MemorySwapMax=0`, `OOMScoreAdjust=-500`, `LimitNOFILE=262144`), HTTP/3 + Zstd TLS termination, default-deny host firewall and idle-IO zero-copy S3 snapshots.',
        codeLabel: 'ts-cloud cluster plan',
        code: `import { planZigSearchCluster } from '@stacksjs/ts-cloud'

const plan = planZigSearchCluster('create', {
  clusterId: 'prod-us-east',
  provider: 'aws',
  region: 'us-east-1',
  size: 'm-4vcpu-8gb',
  consensus: 'raft',
  apiKey: process.env.ZIG_SEARCH_ADMIN_KEY!,
})`,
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
        body: 'Select SEARCH_ENGINE_DRIVER=zig-search and ZIG_SEARCH_MODE=embedded to open collections directly on disk inside your Bun process.',
        codeLabel: 'TypeScript · Stacks ORM / Search',
        code: `import { useZigSearch } from '@stacksjs/search-engine'

const search = await useZigSearch({ mode: 'embedded', dataDir: './storage/search' })
await search.addDocuments('posts', [{ id: '1', title: 'Zero-server search' }])
const hits = await search.search('posts', 'zero server')`,
      },
    ],
  },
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
  api-key="shq_pub_your_scoped_search_key"
  shortcut="k"
  theme="auto"
  stem="en"
></searchhq-search>`,
      },
      {
        heading: 'Install via npm or Pantry and handle selection events',
        body: 'Prefer bundling with Vite, Bun or Stacks? Install @searchhq/elements and import it once. Both <searchhq-search> and <searchhq-search-box> emit composed searchhq:select, searchhq:results and searchhq:error custom events, support Native, Typesense and Meilisearch protocols, and auto-sync with host dark mode.',
        codeLabel: 'TypeScript · Custom Events + Theming',
        code: `import '@searchhq/elements'

const palette = document.querySelector('searchhq-search')
palette?.addEventListener('searchhq:select', (event) => {
  const { item, query } = (event as CustomEvent).detail
  console.log('Selected:', item.title, 'for query:', query)
})`,
      },
    ],
  },
]

export function findDocPage(slug: string): DocPage | undefined {
  return docPages.find(doc => doc.slug === slug)
}
