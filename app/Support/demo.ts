import type { MemNamespace } from './pool/memory'
import type { PoolQuota, SearchResponse } from './pool/types'
import { ensureMemNamespace, memPutDocuments, memSearch } from './pool/memory'
import { engineFetch, getPoolRuntime, poolMode } from './pool/runtime'
import { searchLive } from './pool/search'

/**
 * The public demo: a few documents in a namespace of their own on the same
 * engine customers use, searched with the pool's key, which never leaves the
 * server. Stemming is a setting of a collection, so there is one with it and
 * one without.
 *
 * With no engine configured the documents are searched by the in-process one.
 * Unlike a customer's index they are part of the program, so nothing can be
 * lost; the answer names the engine, and the page says which it was.
 */
interface DemoDocument extends Record<string, unknown> {
  id: string
  title: string
  subtitle: string
  category: 'engine' | 'api' | 'hosting' | 'geo'
  tags: string[]
  importance: number
}

const DOCUMENTS: DemoDocument[] = [
  { id: '1', title: 'Hopeman Close, Elgin', subtitle: 'One-letter last-word prefix lists keep typeahead fast even on short tokens.', category: 'geo', tags: ['address', 'prefix', 'scotland', 'gb'], importance: 98 },
  { id: '2', title: 'Hopeman Crescent, Elgin', subtitle: 'Ranked by static importance at segment build time with zero full-scan spikes.', category: 'geo', tags: ['address', 'prefix', 'gb'], importance: 88 },
  { id: '3', title: 'Rue de Rivoli, Paris', subtitle: 'Block-max WAND skips low-scoring 128-doc blocks on high-frequency terms like "rue".', category: 'geo', tags: ['address', 'france', 'fr', 'paris'], importance: 99 },
  { id: '4', title: 'Rue de la Paix, Paris', subtitle: 'Roaring bitmaps combine country filters with text scoring without copying postings.', category: 'geo', tags: ['address', 'france', 'fr', 'paris'], importance: 94 },
  { id: '5', title: 'Memory-Mapped Immutable Segments', subtitle: 'Indexes live in the OS page cache rather than pinned heap RAM, so imports fit beside live traffic.', category: 'engine', tags: ['mmap', 'segments', 'storage', 'wal'], importance: 97 },
  { id: '6', title: 'FST Term Dictionary & Levenshtein Automata', subtitle: 'Prefix and 1-2 typo searches walk a compact Finite State Transducer instead of expanding candidates.', category: 'engine', tags: ['fst', 'typo', 'prefix', 'fuzzy'], importance: 95 },
  { id: '7', title: 'SIMD Bit-Packed Postings', subtitle: '128-document blocks decoded with Zig @Vector SIMD instructions and per-block max scores.', category: 'engine', tags: ['simd', 'postings', 'wand'], importance: 92 },
  { id: '8', title: 'HNSW int8 & Binary Vector Search', subtitle: 'Memory-mapped quantized HNSW graphs with filtered kNN and Reciprocal Rank Fusion hybrid search.', category: 'engine', tags: ['vector', 'hnsw', 'hybrid', 'rrf', 'knn'], importance: 96 },
  { id: '9', title: 'Zero-Allocation Multi-Language Stemming', subtitle: 'In-place Porter2 English plus French, German, Spanish, Portuguese, Italian and Dutch stemmers match running shoes, runner and run identically.', category: 'engine', tags: ['stemming', 'porter2', 'languages', 'unicode', 'cjk'], importance: 96 },
  { id: '10', title: 'Multi-Writer Raft Consensus Quorum', subtitle: 'Three- or five-node multi-AZ Raft clusters connected over private VPC with automatic leader election, follower write forwarding and CRC32 log durability.', category: 'hosting', tags: ['raft', 'consensus', 'ha', 'quorum', 'failover', 'cluster'], importance: 97 },
  { id: '11', title: 'Typesense-Compatible API Layer', subtitle: 'Drop-in collections, JSONL import, multi_search, aliases, scoped search keys, stemming, synonyms and curation.', category: 'api', tags: ['typesense', 'migration', 'compat', 'synonyms'], importance: 94 },
  { id: '12', title: 'Meilisearch-Compatible API Layer', subtitle: 'Drop-in indexes, schemaless discovery, localizedAttributes stemming, _formatted highlights, async tasks and JWT tenant tokens.', category: 'api', tags: ['meilisearch', 'migration', 'compat', 'tasks', 'highlights'], importance: 94 },
  { id: '13', title: 'Native Zig C ABI & Bun FFI Embedded Mode', subtitle: 'Run zig-search in-process from Bun or Stacks with zero network hop and no external service.', category: 'api', tags: ['bun', 'ffi', 'c-abi', 'embedded', 'stacks'], importance: 91 },
  { id: '14', title: 'Hard-Link Snapshots & Segment-Shipping Replicas', subtitle: 'Instant copy-on-write snapshots uploaded at idle I/O priority and differential read replicas without double memory.', category: 'hosting', tags: ['snapshot', 'backup', 'replica', 's3'], importance: 90 },
  { id: '15', title: 'Shared Multi-Tenant Pool', subtitle: 'Instant namespace creation at sign-up with per-tenant collection, document and QPS quotas inside the engine.', category: 'hosting', tags: ['pool', 'multitenant', 'quotas', 'namespace', 'free'], importance: 95 },
  { id: '16', title: 'Dedicated Clusters in Your Own Cloud', subtitle: 'Plan a tuned cluster for AWS Graviton, Hetzner, Google Cloud or DigitalOcean, and pay your provider for the servers directly.', category: 'hosting', tags: ['byoc', 'aws', 'hetzner', 'gcp', 'digitalocean', 'tls'], importance: 95 },
]

const NAMESPACE = 'searchhq-demo'
const QUOTA: PoolQuota = { tier: 'free', maxCollections: 4, maxDocuments: 1000, searchesPerSecond: 100 }
const COLLECTIONS = { en: 'demo', none: 'demo-unstemmed' } as const
const SCHEMA = {
  id: 'id',
  fields: ['title', 'subtitle', 'keywords'],
  columns: [{ name: 'category', type: 'keyword' as const }, { name: 'importance', type: 'int' as const }],
}
const STORED = DOCUMENTS.map(document => ({ ...document, keywords: document.tags.join(' ') }))

export type DemoStem = keyof typeof COLLECTIONS
export type DemoEngine = 'zig-search' | 'in-process'

let ready: { url: string, done: Promise<void> } | null = null

/** Once per process and engine; a failure is tried again by the next search. */
function seeded(): Promise<void> {
  const { url } = getPoolRuntime()
  if (ready?.url !== url) {
    const done = seedEngine()
    ready = { url, done }
    done.catch(() => {
      if (ready?.done === done)
        ready = null
    })
  }
  return ready!.done
}

async function seedEngine(): Promise<void> {
  const { adminKey } = getPoolRuntime()
  await engineFetch(`/v1/namespaces/${NAMESPACE}`, {
    method: 'PUT',
    apiKey: adminKey,
    body: JSON.stringify({ max_collections: QUOTA.maxCollections, max_documents: QUOTA.maxDocuments, searches_per_second: QUOTA.searchesPerSecond }),
  })
  const access = { apiKey: adminKey, namespace: NAMESPACE }
  const { collections = [] } = await engineFetch('/v1/collections', { method: 'GET', ...access }) as { collections?: Array<{ name: string }> }
  for (const [stem, name] of Object.entries(COLLECTIONS)) {
    if (!collections.some(collection => collection.name === name))
      await engineFetch(`/v1/collections/${name}`, { method: 'PUT', ...access, body: JSON.stringify({ ...SCHEMA, ...(stem === 'none' ? {} : { text: { stem } }) }) })
    await engineFetch(`/v1/collections/${name}/documents`, {
      method: 'POST',
      ...access,
      headers: { 'Content-Type': 'application/x-ndjson' },
      body: `${STORED.map(document => JSON.stringify(document)).join('\n')}\n`,
    })
  }
}

function inProcessNamespace(): MemNamespace {
  const namespace = ensureMemNamespace(NAMESPACE, QUOTA)
  for (const stem of ['en', 'none'] as const) {
    const name = COLLECTIONS[stem]
    if (!namespace.collections.has(name)) {
      namespace.collections.set(name, { schema: { ...SCHEMA, name, stem, vectors: [] }, docs: new Map(), synonyms: new Map(), curations: new Map() })
      memPutDocuments(NAMESPACE, name, STORED)
    }
  }
  return namespace
}

export interface DemoQuery { q: string, category: string, stem: DemoStem, typos: number }

export async function searchDemo({ q, category, stem, typos }: DemoQuery): Promise<SearchResponse & { engine: DemoEngine }> {
  const live = poolMode() === 'live'
  if (live)
    await seeded()
  const search = (filter: string, limit: number) => {
    const query = { q, typos, limit, filter, facets: ['category'], sort: q ? undefined : '-importance' }
    return live
      ? searchLive({ apiKey: getPoolRuntime().adminKey, namespace: NAMESPACE }, COLLECTIONS[stem], query)
      : memSearch(inProcessNamespace(), COLLECTIONS[stem], query)
  }
  const result = await search(category ? `category = ${category}` : '', STORED.length)
  // A chosen category must not hide how many matches the others have.
  const facets = category ? (await search('', 1)).facets : result.facets
  return { ...result, facets, engine: live ? 'zig-search' : 'in-process' }
}

export const DEMO_CATEGORIES: readonly string[] = [...new Set(DOCUMENTS.map(document => document.category))]
