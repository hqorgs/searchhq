import { Action } from '@stacksjs/actions/runtime'
import { response } from '@stacksjs/router'

interface DemoDoc {
  id: string
  title: string
  subtitle: string
  category: 'engine' | 'api' | 'hosting' | 'geo'
  tags: string[]
  importance: number
}

const DEMO_CORPUS: DemoDoc[] = [
  { id: '1', title: 'Hopeman Close, Elgin', subtitle: 'One-letter last-word prefix lists keep typeahead fast even on short tokens.', category: 'geo', tags: ['address', 'prefix', 'scotland', 'gb'], importance: 98 },
  { id: '2', title: 'Hopeman Crescent, Elgin', subtitle: 'Ranked by static importance at segment build time with zero full-scan spikes.', category: 'geo', tags: ['address', 'prefix', 'gb'], importance: 88 },
  { id: '3', title: 'Rue de Rivoli, Paris', subtitle: 'Block-max WAND skips low-scoring 128-doc blocks on high-frequency terms like "rue".', category: 'geo', tags: ['address', 'france', 'fr', 'paris'], importance: 99 },
  { id: '4', title: 'Rue de la Paix, Paris', subtitle: 'Roaring bitmaps combine country filters with text scoring without copying postings.', category: 'geo', tags: ['address', 'france', 'fr', 'paris'], importance: 94 },
  { id: '5', title: 'Memory-Mapped Immutable Segments', subtitle: 'Indexes live in the OS page cache rather than pinned heap RAM, so imports fit beside live traffic.', category: 'engine', tags: ['mmap', 'segments', 'storage', 'wal'], importance: 97 },
  { id: '6', title: 'FST Term Dictionary & Levenshtein Automata', subtitle: 'Prefix and 1-2 typo searches walk a compact Finite State Transducer instead of expanding candidates.', category: 'engine', tags: ['fst', 'typo', 'prefix', 'fuzzy'], importance: 95 },
  { id: '7', title: 'SIMD Bit-Packed Postings', subtitle: '128-document blocks decoded with Zig @Vector SIMD instructions and per-block max scores.', category: 'engine', tags: ['simd', 'postings', 'wand'], importance: 92 },
  { id: '8', title: 'HNSW int8 & Binary Vector Search', subtitle: 'Memory-mapped quantized HNSW graphs with filtered kNN and Reciprocal Rank Fusion hybrid search.', category: 'engine', tags: ['vector', 'hnsw', 'hybrid', 'rrf', 'knn'], importance: 96 },
  { id: '9', title: 'Typesense-Compatible API Layer', subtitle: 'Drop-in collections, JSONL import, multi_search, aliases, scoped search keys, synonyms and curation.', category: 'api', tags: ['typesense', 'migration', 'compat', 'synonyms'], importance: 94 },
  { id: '10', title: 'Meilisearch-Compatible API Layer', subtitle: 'Drop-in indexes, schemaless discovery, async tasks, federated multi-search and JWT tenant tokens.', category: 'api', tags: ['meilisearch', 'migration', 'compat', 'tasks'], importance: 93 },
  { id: '11', title: 'Native Zig C ABI & Bun FFI Embedded Mode', subtitle: 'Run zig-search in-process from Bun or Stacks with zero network hop and no external service.', category: 'api', tags: ['bun', 'ffi', 'c-abi', 'embedded', 'stacks'], importance: 91 },
  { id: '12', title: 'Hard-Link Snapshots & Segment-Shipping Replicas', subtitle: 'Instant copy-on-write snapshots and differential read replicas without double memory.', category: 'hosting', tags: ['snapshot', 'backup', 'replica', 's3'], importance: 90 },
  { id: '13', title: 'Shared Multi-Tenant Pool', subtitle: 'Instant namespace creation at sign-up with per-tenant collection, document and QPS quotas inside the engine.', category: 'hosting', tags: ['pool', 'multitenant', 'quotas', 'namespace'], importance: 95 },
  { id: '14', title: 'Dedicated Clusters on ts-cloud', subtitle: 'Single-tenant machines sized and placed in your chosen region with automated Caddy TLS and zero-downtime resize.', category: 'hosting', tags: ['dedicated', 'cluster', 'ts-cloud', 'tls'], importance: 92 },
]

function editDistanceAtMostOne(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1)
    return false
  let i = 0
  let j = 0
  let edits = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++
      j++
    }
    else {
      if (++edits > 1)
        return false
      if (a.length > b.length)
        i++
      else if (b.length > a.length)
        j++
      else {
        i++
        j++
      }
    }
  }
  return edits + (a.length - i) + (b.length - j) <= 1
}

export default new Action({
  name: 'DemoSearchAction',
  description: 'Public instant-search demo endpoint showcasing prefix, typo tolerance and facets',
  method: 'GET',

  async handle(request) {
    const started = performance.now()
    const rawQ = String(request.get('q') ?? '').trim().toLowerCase()
    const category = String(request.get('category') ?? '').trim().toLowerCase()
    const terms = rawQ ? rawQ.split(/\s+/).filter(Boolean) : []

    const matched: Array<{ doc: DemoDoc, score: number }> = []
    for (const doc of DEMO_CORPUS) {
      if (category && doc.category !== category)
        continue
      if (!terms.length) {
        matched.push({ doc, score: doc.importance })
        continue
      }
      const words = `${doc.title} ${doc.subtitle} ${doc.tags.join(' ')}`.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)
      let score = 0
      let allMatched = true
      for (const term of terms) {
        if (words.some(w => w === term)) {
          score += 30
        }
        else if (words.some(w => w.startsWith(term))) {
          score += 20
        }
        else if (term.length >= 4 && words.some(w => editDistanceAtMostOne(term, w))) {
          score += 10
        }
        else {
          allMatched = false
          break
        }
      }
      if (allMatched)
        matched.push({ doc, score: score + doc.importance * 0.1 })
    }

    matched.sort((a, b) => b.score - a.score)

    const facetCounts = new Map<string, number>()
    for (const item of matched)
      facetCounts.set(item.doc.category, (facetCounts.get(item.doc.category) ?? 0) + 1)

    return response.json({
      data: {
        query: rawQ,
        found: matched.length,
        took_ms: Number((performance.now() - started).toFixed(2)),
        facets: {
          category: [...facetCounts.entries()].map(([value, count]) => ({ value, count })),
        },
        hits: matched.map(({ doc, score }) => ({
          id: doc.id,
          score: Number(score.toFixed(2)),
          document: doc,
        })),
      },
    })
  },
})
