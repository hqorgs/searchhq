export interface DocPage {
  slug: string
  title: string
  category: 'Getting Started' | 'APIs' | 'Engine' | 'SDKs'
  summary: string
  sections: Array<{ heading: string, body: string, code?: string }>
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
        heading: '2. Create a collection and index documents',
        body: 'Define searchable text fields, typed columns (int, float, keyword, geo) and optional vector indexes in one PUT request, then stream newline-delimited JSON documents.',
        code: `PUT /v1/collections/products
Authorization: Bearer $SEARCHHQ_ADMIN_KEY

{"fields":["title","description"],"columns":[{"name":"category","type":"keyword"},{"name":"price","type":"float"}]}

POST /v1/collections/products/documents
Content-Type: application/x-ndjson

{"id":"1","title":"Trail Runner","description":"Lightweight waterproof shoe","category":"footwear","price":139}`,
      },
      {
        heading: '3. Search with typo tolerance and filters',
        body: 'Query the collection over GET or POST with filters, facets, sorting and per-request deadlines.',
        code: `POST /v1/collections/products/search
Authorization: Bearer $SEARCHHQ_SEARCH_KEY

{"q":"tril runer","filter":"category = footwear AND price <= 150","facets":["category"],"typos":1}`,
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
        code: `PUT /v1/aliases/streets
Authorization: Bearer $SEARCHHQ_ADMIN_KEY

{"collection":"streets_v2026_12"}`,
      },
      {
        heading: 'Hard-link snapshots and segment replication',
        body: 'Trigger an instantaneous hard-link snapshot or stream immutable segment files from a primary writer to read replicas.',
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
        body: 'zig-search implements Typesense collections, JSONL import, search, multi_search, aliases, API keys, HMAC scoped keys, synonyms, curation overrides and search presets.',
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
        heading: 'Indexes, async tasks and JWT tenant tokens',
        body: 'Supports schemaless document discovery, partial PUT merges, all 14 settings endpoints, federated multi-search, async task status polling and HS256 JWT tenant tokens.',
        code: `import { Meilisearch } from 'meilisearch'

const client = new Meilisearch({
  host: 'https://pool.searchhq.org',
  apiKey: process.env.SEARCHHQ_ADMIN_KEY,
})`,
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
    slug: 'embedded-bun-ffi',
    title: 'Embedded mode (Bun FFI and Stacks)',
    category: 'SDKs',
    summary: 'Run zig-search directly in-process via C ABI + Bun FFI with no server daemon required.',
    sections: [
      {
        heading: 'Stacks zig-search driver in embedded mode',
        body: 'Select SEARCH_ENGINE_DRIVER=zig-search and ZIG_SEARCH_MODE=embedded to open collections directly on disk inside your Bun process.',
        code: `import { useZigSearch } from '@stacksjs/search-engine'

const search = await useZigSearch({ mode: 'embedded', dataDir: './storage/search' })
await search.addDocuments('posts', [{ id: '1', title: 'Zero-server search' }])
const hits = await search.search('posts', 'zero server')`,
      },
    ],
  },
]

export function findDocPage(slug: string): DocPage | undefined {
  return docPages.find(doc => doc.slug === slug)
}
