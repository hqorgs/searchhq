import { Action } from '@stacksjs/actions/runtime'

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
  { id: '9', title: 'Zero-Allocation Multi-Language Stemming', subtitle: 'In-place Porter2 English plus French, German, Spanish, Portuguese, Italian and Dutch stemmers match running shoes, runner and run identically.', category: 'engine', tags: ['stemming', 'porter2', 'languages', 'unicode', 'cjk'], importance: 96 },
  { id: '10', title: 'Multi-Writer Raft Consensus Quorum', subtitle: 'Three- or five-node multi-AZ Raft clusters connected over private VPC with automatic leader election, follower write forwarding and CRC32 log durability.', category: 'hosting', tags: ['raft', 'consensus', 'ha', 'quorum', 'failover', 'cluster'], importance: 97 },
  { id: '11', title: 'Typesense-Compatible API Layer', subtitle: 'Drop-in collections, JSONL import, multi_search, aliases, scoped search keys, stemming, synonyms and curation.', category: 'api', tags: ['typesense', 'migration', 'compat', 'synonyms'], importance: 94 },
  { id: '12', title: 'Meilisearch-Compatible API Layer', subtitle: 'Drop-in indexes, schemaless discovery, localizedAttributes stemming, _formatted highlights, async tasks and JWT tenant tokens.', category: 'api', tags: ['meilisearch', 'migration', 'compat', 'tasks', 'highlights'], importance: 94 },
  { id: '13', title: 'Native Zig C ABI & Bun FFI Embedded Mode', subtitle: 'Run zig-search in-process from Bun or Stacks with zero network hop and no external service.', category: 'api', tags: ['bun', 'ffi', 'c-abi', 'embedded', 'stacks'], importance: 91 },
  { id: '14', title: 'Hard-Link Snapshots & Segment-Shipping Replicas', subtitle: 'Instant copy-on-write snapshots uploaded at idle I/O priority and differential read replicas without double memory.', category: 'hosting', tags: ['snapshot', 'backup', 'replica', 's3'], importance: 90 },
  { id: '15', title: 'Shared Multi-Tenant Pool', subtitle: 'Instant namespace creation at sign-up with per-tenant collection, document and QPS quotas inside the engine.', category: 'hosting', tags: ['pool', 'multitenant', 'quotas', 'namespace', 'free'], importance: 95 },
  { id: '16', title: 'BYOC Cloud Clusters via ts-cloud & Pantry', subtitle: 'Provision kernel-tuned AWS Graviton ARM64, Hetzner, GCP or DigitalOcean clusters directly into your own cloud account with zero compute markup.', category: 'hosting', tags: ['byoc', 'aws', 'hetzner', 'gcp', 'ts-cloud', 'pantry', 'tls'], importance: 95 },
]

function stemEnglish(word: string): string {
  if (word.length < 4 || /\d/.test(word))
    return word
  const irregular: Record<string, string> = {
    running: 'run',
    runner: 'run',
    runners: 'run',
    runs: 'run',
    ran: 'run',
    connected: 'connect',
    connecting: 'connect',
    connection: 'connect',
    connections: 'connect',
    connects: 'connect',
    studies: 'studi',
    studying: 'studi',
    studied: 'studi',
    searching: 'search',
    searches: 'search',
    searched: 'search',
    clustering: 'cluster',
    clusters: 'cluster',
    clustered: 'cluster',
    replicated: 'replic',
    replicating: 'replic',
    replication: 'replic',
    replicas: 'replic',
    stemmed: 'stem',
    stemming: 'stem',
    stemmers: 'stem',
    stemmer: 'stem',
  }
  if (irregular[word])
    return irregular[word]!
  if (word.endsWith('ies') && word.length > 4)
    return `${word.slice(0, -3)}i`
  if (word.endsWith('ing') && word.length > 5)
    return word.slice(0, -3).replace(/([bcdfghjklmnpqrstvwxz])\1$/, '$1')
  if (word.endsWith('ed') && word.length > 4)
    return word.slice(0, -2).replace(/([bcdfghjklmnpqrstvwxz])\1$/, '$1')
  if (word.endsWith('es') && word.length > 4)
    return word.slice(0, -2)
  if (word.endsWith('s') && !word.endsWith('ss') && word.length > 3)
    return word.slice(0, -1)
  return word
}

function editDistanceAtMost(a: string, b: string, maxEdits: number): number {
  if (maxEdits <= 0)
    return a === b ? 0 : 99
  if (Math.abs(a.length - b.length) > maxEdits)
    return 99
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0]!
    dp[0] = i
    let rowMin = i
    for (let j = 1; j <= b.length; j++) {
      const temp = dp[j]!
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      dp[j] = Math.min(dp[j]! + 1, dp[j - 1]! + 1, prev + cost)
      prev = temp
      if (dp[j]! < rowMin)
        rowMin = dp[j]!
    }
    if (rowMin > maxEdits)
      return 99
  }
  return dp[b.length]!
}

type MatchKind = 'exact' | 'prefix' | 'stemmed' | 'typo'

export default new Action({
  name: 'DemoSearchAction',
  description: 'Public instant-search demo endpoint showcasing prefix, stemming, typo tolerance, highlighting and facets',
  method: 'GET',

  async handle(request) {
    const started = performance.now()
    const rawQ = String(request.get('q') ?? '').trim().slice(0, 200).toLowerCase()
    const category = String(request.get('category') ?? '').trim().toLowerCase()
    const stemParam = String(request.get('stem') ?? 'en').trim().toLowerCase()
    const stemEnabled = stemParam !== 'none' && stemParam !== 'false' && stemParam !== '0'
    const rawTypos = Number(request.get('typos') ?? 1)
    const maxTypos = Number.isFinite(rawTypos) ? Math.max(0, Math.min(2, Math.trunc(rawTypos))) : 1
    const terms = rawQ ? rawQ.split(/\s+/).filter(Boolean).slice(0, 12) : []

    const facetCounts = new Map<string, number>()
    const matched: Array<{ doc: DemoDoc, score: number, matchKinds: MatchKind[], matchedTokens: string[] }> = []
    for (const doc of DEMO_CORPUS) {
      if (!terms.length) {
        facetCounts.set(doc.category, (facetCounts.get(doc.category) ?? 0) + 1)
        if (!category || doc.category === category)
          matched.push({ doc, score: doc.importance, matchKinds: [], matchedTokens: [] })
        continue
      }
      const words = `${doc.title} ${doc.subtitle} ${doc.tags.join(' ')}`.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)
      const stemmedWords = stemEnabled ? words.map(stemEnglish) : []
      let score = 0
      let allMatched = true
      const matchKinds = new Set<MatchKind>()
      const matchedTokens = new Set<string>()

      for (const term of terms) {
        const exactHit = words.find(w => w === term)
        if (exactHit) {
          score += 30
          matchKinds.add('exact')
          matchedTokens.add(exactHit)
          continue
        }
        const prefixHit = words.find(w => w.startsWith(term))
        if (prefixHit) {
          score += 22
          matchKinds.add('prefix')
          matchedTokens.add(prefixHit)
          continue
        }
        if (stemEnabled) {
          const termStem = stemEnglish(term)
          const stemIdx = stemmedWords.findIndex(sw => sw === termStem)
          if (stemIdx >= 0) {
            score += 18
            matchKinds.add('stemmed')
            matchedTokens.add(words[stemIdx]!)
            continue
          }
        }
        if (maxTypos > 0 && term.length >= 4) {
          const typoHit = words.find(w => editDistanceAtMost(term, w, maxTypos) <= maxTypos)
          if (typoHit) {
            score += 10
            matchKinds.add('typo')
            matchedTokens.add(typoHit)
            continue
          }
        }
        allMatched = false
        break
      }
      if (allMatched) {
        facetCounts.set(doc.category, (facetCounts.get(doc.category) ?? 0) + 1)
        if (!category || doc.category === category)
          matched.push({ doc, score: score + doc.importance * 0.1, matchKinds: [...matchKinds], matchedTokens: [...matchedTokens] })
      }
    }

    matched.sort((a, b) => b.score - a.score)

    return new Response(JSON.stringify({
      data: {
        query: rawQ,
        stem: stemEnabled ? 'en' : 'none',
        typos: maxTypos,
        found: matched.length,
        took_ms: Number((performance.now() - started).toFixed(2)),
        facets: {
          category: [...facetCounts.entries()].map(([value, count]) => ({ value, count })),
        },
        hits: matched.map(({ doc, score, matchKinds, matchedTokens }) => ({
          id: doc.id,
          score: Number(score.toFixed(2)),
          match_kinds: matchKinds,
          matched_tokens: matchedTokens,
          document: doc,
        })),
      },
    }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Cross-Origin-Resource-Policy': 'cross-origin',
        'Cache-Control': 'no-store',
      },
    })
  },
})
