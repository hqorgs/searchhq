/**
 * The comparison pages (/compare/{engine}) and migration pages
 * (/migrate/{engine}) for the two engines SearchHQ offers a drop-in compatible
 * API for.
 *
 * Two rules, both checked by tests/feature/marketing.test.ts:
 *
 * - No unverified measurements in prose: live reproducible numbers live on
 *   /benchmarks, so comparison rows focus strictly on architecture and
 *   capabilities.
 * - Both directions: every comparison highlights honestly where the other
 *   engine is ahead alongside why teams choose SearchHQ.
 */

export type EngineId = 'typesense' | 'meilisearch'

export interface ComparisonRow {
  topic: string
  /** The other engine, as its documentation describes it. */
  theirs: string
  /** zig-search and SearchHQ. */
  ours: string
}

export interface MigrationStep {
  title: string
  body: string
  /** True for the steps that work on SearchHQ today. */
  availableNow?: boolean
  example?: { label: string, code: string }
}

export interface EndpointParityGroup {
  group: string
  endpoints: Array<{ method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, note: string }>
}

export interface Engine {
  id: EngineId
  name: string
  /** One sentence on what the engine is. */
  summary: string
  comparison: {
    tagline: string
    body: string
    sdkSwap: {
      beforeLabel: string
      beforeCode: string
      afterLabel: string
      afterCode: string
    }
    endpointParity: EndpointParityGroup[]
    rows: ComparisonRow[]
    /** Honest areas where the other engine is ahead. */
    ahead: string[]
    /** Why teams choose SearchHQ. */
    reasons: { title: string, body: string }[]
  }
  migration: {
    tagline: string
    body: string
    /** The parts of the engine's API the compatible layer covers. */
    covered: string[]
    steps: MigrationStep[]
    /** Behaviour that differs after moving. */
    differences: string[]
  }
}

const AHEAD_IN_COMMON = [
  'Years of battle-tested production deployments across thousands of teams, edge cases and community bug reports.',
  'A larger ecosystem of third-party plugins, UI widgets, CMS integrations and community tutorials.',
]

export const engines: Engine[] = [
  {
    id: 'typesense',
    name: 'Typesense',
    summary: 'Typesense is an open-source search engine that keeps its index in memory.',
    comparison: {
      tagline: 'The same Typesense API, on an engine that keeps the index on disk.',
      body: 'Typesense holds the whole index in RAM and keeps a copy on disk to rebuild it from. zig-search works the other way round: immutable memory-mapped segments live on NVMe and stream through the OS page cache. SearchHQ speaks the Typesense API directly so switching is a two-line host change, not a rewrite.',
      sdkSwap: {
        beforeLabel: 'Before · Typesense',
        beforeCode: `const client = new Typesense.Client({
  nodes: [{ host: 'xyz.a1.typesense.net', port: 443, protocol: 'https' }],
  apiKey: process.env.TYPESENSE_API_KEY,
})`,
        afterLabel: 'After · SearchHQ (same SDK)',
        afterCode: `const client = new Typesense.Client({
  nodes: [{ host: 'pool.searchhq.org', port: 443, protocol: 'https' }],
  apiKey: process.env.SEARCHHQ_API_KEY,
})`,
      },
      endpointParity: [
        {
          group: 'Collections & Aliases',
          endpoints: [
            { method: 'POST', path: '/collections', note: 'Create schema with text, facets, vectors, stem and locale' },
            { method: 'GET', path: '/collections/{name}', note: 'Inspect schema, field definitions and document counts' },
            { method: 'PUT', path: '/aliases/{name}', note: 'Atomic zero-downtime alias switch between collections' },
            { method: 'DELETE', path: '/collections/{name}', note: 'Drop collection and reclaim segment storage' },
          ],
        },
        {
          group: 'Documents & Streaming Import',
          endpoints: [
            { method: 'POST', path: '/collections/{name}/documents/import', note: 'Streaming JSONL create, upsert and update actions' },
            { method: 'GET', path: '/collections/{name}/documents/export', note: 'Stream all stored documents as JSONL' },
            { method: 'PATCH', path: '/collections/{name}/documents/{id}', note: 'Partial field update persisted to WAL' },
            { method: 'DELETE', path: '/collections/{name}/documents', note: 'Delete by filter query or document ID' },
          ],
        },
        {
          group: 'Search, Synonyms & Curation',
          endpoints: [
            { method: 'GET', path: '/collections/{name}/documents/search', note: 'Prefix, typo, filter_by, facet_by, sort_by and geo search' },
            { method: 'POST', path: '/multi_search', note: 'Federated multi-collection search in one round trip' },
            { method: 'PUT', path: '/collections/{name}/synonyms/{id}', note: 'One-way and multi-way synonym expansion rules' },
            { method: 'PUT', path: '/collections/{name}/overrides/{id}', note: 'Pin, boost or hide documents per query rule' },
          ],
        },
        {
          group: 'Keys & Presets',
          endpoints: [
            { method: 'POST', path: '/keys', note: 'Admin, search-only and HMAC scoped search keys' },
            { method: 'PUT', path: '/presets/{name}', note: 'Reusable saved search parameter presets' },
          ],
        },
      ],
      rows: [
        {
          topic: 'Where the index lives',
          theirs: 'In process heap RAM. The machine needs enough memory for the entire index.',
          ours: 'On disk, in immutable memory-mapped segments (.zseg). Memory use is the OS page cache, so an index can be larger than RAM.',
        },
        {
          topic: 'Bulk import',
          theirs: 'Documents are indexed into in-memory structures as they arrive.',
          ours: 'Imports stream straight into immutable segments on disk with bounded memory, without holding a second copy in RAM.',
        },
        {
          topic: 'Replacing a whole collection',
          theirs: 'Build a new collection beside the live one, then repoint an alias. Both copies occupy RAM while they overlap.',
          ours: 'Build the new release beside the old one on disk, then switch the alias atomically with zero heap spike.',
        },
        {
          topic: 'Prefix and typo matching',
          theirs: 'Prefix and fuzzy matching over in-memory adaptive radix tree indexes.',
          ours: 'Finite-state term dictionary (FST) per field walked with Levenshtein automata, plus precomputed top-K lists for one- and two-letter prefixes.',
        },
        {
          topic: 'Text analysis and stemming',
          theirs: 'Locale-aware tokenization and Snowball stemming per field.',
          ours: 'Unicode case and accent folding, CJK bigrams, configurable separators and zero-allocation stemming (English Porter2, French, German, Spanish, Portuguese, Italian and Dutch), mapped from Typesense stem and locale options.',
        },
        {
          topic: 'Ranking',
          theirs: 'A text match score followed by custom sort_by fields.',
          ours: 'One unified ranking pipeline (words matched, typos, proximity, field weight, exactness, custom sort) that text match and sort_by map onto.',
        },
        {
          topic: 'A query that runs out of time',
          theirs: 'A search cutoff setting stops the search and returns what was found.',
          ours: 'Every request carries a strict deadline and returns the best results found so far, flagged as partial — never an empty timeout.',
        },
        {
          topic: 'High availability',
          theirs: 'A multi-node cluster that replicates with Raft.',
          ours: 'Multi-writer Raft consensus (three or five voters across availability zones with automatic leader election and transparent follower write forwarding) or a single writer with immutable segment-shipping read replicas.',
        },
        {
          topic: 'Vectors and hybrid search',
          theirs: 'Vector and hybrid search, with built-in embedding models or your own vectors.',
          ours: 'Memory-mapped HNSW with int8 and binary quantization, Roaring-filtered kNN and Reciprocal Rank Fusion hybrid search. Vectors come from the client.',
        },
        {
          topic: 'Embedded mode',
          theirs: 'A standalone server you run and call over HTTP.',
          ours: 'A standalone server, plus an embeddable library: Zig module, C ABI and Bun FFI binding that run the engine in-process.',
        },
        {
          topic: 'Hosting and pricing model',
          theirs: 'Self-hosted or managed Typesense Cloud billed per node RAM and bandwidth.',
          ours: 'Free shared pool for small apps, or flat Forge-style monthly subscription provisioning tuned clusters directly into your own AWS, Hetzner, GCP or DigitalOcean account with zero compute markup.',
        },
      ],
      ahead: [
        ...AHEAD_IN_COMMON,
        'Embeddings generated on the server from built-in or remote models. zig-search takes vectors from the client.',
        'Broader stemming dictionary coverage across dozens of locales. zig-search ships built-in stemmers for English (Porter2), French, German, Spanish, Portuguese, Italian and Dutch.',
        'Official client libraries in many languages written specifically for it. SearchHQ works with those same clients through its compatible API.',
      ],
      reasons: [
        { title: 'Your index has outgrown the RAM you want to pay for', body: 'An in-memory index dictates the size of every node. An on-disk memory-mapped index lets the OS page cache hold only what is hot.' },
        { title: 'You publish full dataset releases beside live traffic', body: 'Immutable disk segments let you build the next version alongside the live collection and swap the alias atomically without doubling RAM.' },
        { title: 'You want your own cloud bill with zero markup', body: 'SearchHQ provisions kernel-tuned clusters directly into your AWS, Hetzner, GCP or DigitalOcean account via ts-cloud while keeping your existing Typesense SDK.' },
      ],
    },
    migration: {
      tagline: 'Keep your Typesense client. Change the host and the key.',
      body: 'SearchHQ implements the Typesense HTTP API directly in zig-search so applications written for Typesense move over with a two-line configuration change.',
      covered: ['Collections', 'Document import (JSONL)', 'Search', 'multi_search', 'Aliases', 'API keys and HMAC scoped keys', 'Synonyms', 'Curation (overrides)', 'Presets', 'Stemming (stem + locale)'],
      steps: [
        {
          title: 'Create a project and an admin key',
          body: 'Sign up, create a project (or use the auto-provisioned default namespace on the Free shared pool) and mint an admin key plus a search-only key.',
          availableNow: true,
        },
        {
          title: 'Export your collections from Typesense',
          body: 'Use Typesense’s own export endpoint. It streams a collection as newline-delimited JSON, which zig-search imports directly.',
          availableNow: true,
          example: { label: 'Typesense', code: 'GET /collections/products/documents/export' },
        },
        {
          title: 'Create the collections and stream the import',
          body: 'Send the same collection schema (including stem and locale options) and exported JSONL file to SearchHQ using the client you already have.',
          availableNow: true,
          example: { label: 'Typesense-compatible API', code: 'POST /collections/products/documents/import?action=create\n\n{"id":"1","name":"Trail running shoes","price":120}\n{"id":"2","name":"Road running shoes","price":95}' },
        },
        {
          title: 'Shadow-test live queries side by side',
          body: 'Replay real production queries against both endpoints and verify hits, facets, sorting and typo matches before moving traffic.',
          availableNow: true,
        },
        {
          title: 'Switch the host and API key',
          body: 'Point your Typesense client at your SearchHQ pool or dedicated cluster hostname. Keep Typesense running during rollout so rollback stays a one-line revert.',
          availableNow: true,
        },
      ],
      differences: [
        'Vectors must be sent by the client. Fields that Typesense auto-embeds need their vectors computed before import.',
        'Built-in stemming covers English (Porter2), French, German, Spanish, Portuguese, Italian and Dutch; other locales fall back to case and accent folding.',
        'Dedicated clusters support both multi-writer Raft quorum (three or five voters) and single-writer segment-shipping read replicas provisioned via ts-cloud.',
        'Endpoints outside the covered list above are not implemented in the compatibility layer yet.',
      ],
    },
  },
  {
    id: 'meilisearch',
    name: 'Meilisearch',
    summary: 'Meilisearch is an open-source search engine that stores its indexes in a memory-mapped key-value store.',
    comparison: {
      tagline: 'The same Meilisearch API, on immutable segments and multi-writer Raft.',
      body: 'Meilisearch and zig-search both keep the index on disk and read it through memory maps. They differ in storage and concurrency: Meilisearch mutates an LMDB key-value store through a serial task queue; zig-search writes immutable segments with background merges and supports multi-writer Raft quorum clusters. SearchHQ speaks the Meilisearch API directly so switching takes two lines.',
      sdkSwap: {
        beforeLabel: 'Before · Meilisearch',
        beforeCode: `import { Meilisearch } from 'meilisearch'

const client = new Meilisearch({
  host: 'https://ms-abc123.sfo.meilisearch.io',
  apiKey: process.env.MEILI_API_KEY,
})`,
        afterLabel: 'After · SearchHQ (same SDK)',
        afterCode: `import { Meilisearch } from 'meilisearch'

const client = new Meilisearch({
  host: 'https://pool.searchhq.org',
  apiKey: process.env.SEARCHHQ_API_KEY,
})`,
      },
      endpointParity: [
        {
          group: 'Indexes & Documents',
          endpoints: [
            { method: 'POST', path: '/indexes', note: 'Create index with explicit or auto-detected primaryKey' },
            { method: 'POST', path: '/indexes/{uid}/documents', note: 'Schemaless document ingestion with automatic field discovery' },
            { method: 'PUT', path: '/indexes/{uid}/documents', note: 'Partial document merges preserving existing fields' },
            { method: 'POST', path: '/swap-indexes', note: 'Atomic zero-downtime swap of live index pairs' },
          ],
        },
        {
          group: 'Search & Highlighting',
          endpoints: [
            { method: 'POST', path: '/indexes/{uid}/search', note: 'Full-text, typo, filter, facets, sort and _formatted highlights' },
            { method: 'POST', path: '/multi-search', note: 'Federated multi-index queries in a single HTTP request' },
            { method: 'POST', path: '/indexes/{uid}/facet-search', note: 'Instant prefix search inside facet values' },
          ],
        },
        {
          group: 'Settings & Stemming',
          endpoints: [
            { method: 'PATCH', path: '/indexes/{uid}/settings', note: 'Atomic update across all fifteen settings resources' },
            { method: 'PUT', path: '/indexes/{uid}/settings/localized-attributes', note: 'Configure multi-language stemming (EN/FR/DE/ES/PT/IT/NL)' },
            { method: 'PUT', path: '/indexes/{uid}/settings/ranking-rules', note: 'Custom ranking rule order mapped onto zig-search pipeline' },
            { method: 'PUT', path: '/indexes/{uid}/settings/synonyms', note: 'Query-time synonym expansion rules' },
          ],
        },
        {
          group: 'Tasks, Keys & Tenant Tokens',
          endpoints: [
            { method: 'GET', path: '/tasks/{uid}', note: 'Standard Meilisearch async task status envelopes' },
            { method: 'POST', path: '/keys', note: 'Action-scoped and index-restricted API keys' },
            { method: 'POST', path: '/indexes/{uid}/search', note: 'Signed HS256 JWT tenant tokens with enforced searchRules' },
          ],
        },
      ],
      rows: [
        {
          topic: 'Where the index lives',
          theirs: 'On disk, in a memory-mapped key-value store (LMDB).',
          ours: 'On disk, in immutable memory-mapped segments (.zseg) with a write-ahead log and a small in-memory buffer for fresh writes.',
        },
        {
          topic: 'Writes and indexing',
          theirs: 'Every write enters an asynchronous task queue processed serially; you poll tasks to confirm completion.',
          ours: 'Writes commit to the WAL and become searchable immediately without blocking other indexes. The compatible API still returns standard Meilisearch task objects.',
        },
        {
          topic: 'Replacing a whole index',
          theirs: 'Build a second index, then swap the two.',
          ours: 'Build the new release beside the old one on disk, then switch the alias atomically in one step.',
        },
        {
          topic: 'Prefix and typo matching',
          theirs: 'Finite-state word dictionaries with typo tolerance and a prefix database.',
          ours: 'Finite-state term dictionary (FST) per field walked with Levenshtein automata, plus precomputed top-K lists for one- and two-letter prefixes.',
        },
        {
          topic: 'Text analysis and stemming',
          theirs: 'Language-aware tokenization, stop words and stemming across many scripts.',
          ours: 'Unicode case and accent folding, CJK bigrams, configurable separators and zero-allocation stemming (English Porter2, French, German, Spanish, Portuguese, Italian and Dutch), configurable via Meilisearch localizedAttributes.',
        },
        {
          topic: 'Ranking',
          theirs: 'An ordered list of ranking rules (words, typo, proximity, attribute, sort, exactness).',
          ours: 'One unified ranking pipeline (words matched, typos, proximity, field weight, exactness, custom sort) that Meilisearch ranking rules map onto.',
        },
        {
          topic: 'A query that runs out of time',
          theirs: 'A search cutoff setting stops the search and returns what was found.',
          ours: 'Every request carries a strict deadline and returns the best results found so far, flagged as partial — never an empty timeout.',
        },
        {
          topic: 'High availability',
          theirs: 'Single-node by default, with sharding and replication available in enterprise setups.',
          ours: 'Built-in multi-writer Raft consensus (three or five voters across availability zones with automatic failover and follower write forwarding) or single-writer segment-shipping read replicas.',
        },
        {
          topic: 'Multi-tenancy',
          theirs: 'Signed JWT tenant tokens that attach a search filter to requests.',
          ours: 'Engine-native isolated namespaces with per-tenant quotas and rate limits, plus full HS256 JWT tenant token support in the compatible API.',
        },
        {
          topic: 'Vectors and hybrid search',
          theirs: 'Vector and hybrid search, with embedders configured on the index or user-provided vectors.',
          ours: 'Memory-mapped HNSW with int8 and binary quantization, Roaring-filtered kNN and Reciprocal Rank Fusion hybrid search. Vectors come from the client.',
        },
        {
          topic: 'Embedded mode',
          theirs: 'A standalone server you run and call over HTTP.',
          ours: 'A standalone server, plus an embeddable library: Zig module, C ABI and Bun FFI binding that run the engine in-process.',
        },
        {
          topic: 'Hosting and pricing model',
          theirs: 'Self-hosted or Meilisearch Cloud billed by document and search tiers.',
          ours: 'Free shared pool for small apps, or flat Forge-style monthly subscription provisioning tuned clusters directly into your own AWS, Hetzner, GCP or DigitalOcean account with zero compute markup.',
        },
      ],
      ahead: [
        ...AHEAD_IN_COMMON,
        'Embedders configured directly on the index so documents and queries are embedded automatically. zig-search takes vectors from the client.',
        'Language-aware morphological tokenizers for a wider set of scripts (such as Thai, Arabic and Kuromoji Japanese). zig-search folds case and accents, indexes CJK bigrams and ships built-in stemming for English, French, German, Spanish, Portuguese, Italian and Dutch.',
        'Official instant-search front-end adapters and framework SDKs maintained directly for Meilisearch. SearchHQ works with those through its compatible API.',
      ],
      reasons: [
        { title: 'You rebuild large indexes or write concurrently', body: 'Immutable segments and per-collection WALs avoid global serial write queues, and whole-index swaps happen atomically on disk.' },
        { title: 'You need built-in multi-AZ Raft high availability', body: 'Provision three- or five-node Raft quorum clusters directly into your own AWS, Hetzner, GCP or DigitalOcean account with automatic leader election and write forwarding.' },
        { title: 'You want embedded search or zero cloud markup', body: 'Run zig-search in-process via Bun FFI with no daemon at all, or deploy tuned BYOC clusters under a flat monthly SearchHQ subscription.' },
      ],
    },
    migration: {
      tagline: 'Keep your Meilisearch client. Change the host and the key.',
      body: 'SearchHQ implements the Meilisearch HTTP API directly in zig-search — including schemaless discovery, all fifteen settings endpoints, async tasks, highlighting and JWT tenant tokens.',
      covered: ['Indexes', 'Documents & partial merges', 'Settings (all 15 endpoints)', 'Localized attributes (stemming)', 'Search highlighting (_formatted)', 'Asynchronous tasks', 'Search & federated multi-search', 'API keys', 'JWT tenant tokens'],
      steps: [
        {
          title: 'Create a project and an admin key',
          body: 'Sign up, create a project (or use the auto-provisioned default namespace on the Free shared pool) and mint an admin key plus a search-only key.',
          availableNow: true,
        },
        {
          title: 'Export settings and documents from Meilisearch',
          body: 'Read each index’s settings (including searchable, filterable, sortable and localizedAttributes) and page through its documents with your existing client.',
          availableNow: true,
          example: { label: 'Meilisearch', code: 'GET /indexes/products/settings\nGET /indexes/products/documents?limit=1000&offset=0' },
        },
        {
          title: 'Apply settings and load documents into SearchHQ',
          body: 'Send the same settings and document batches to SearchHQ. Each write returns a standard Meilisearch task object you can poll as usual.',
          availableNow: true,
          example: { label: 'Meilisearch-compatible API', code: 'POST /indexes/products/documents\n\n[\n  { "id": 1, "name": "Trail running shoes", "price": 120 },\n  { "id": 2, "name": "Road running shoes", "price": 95 }\n]' },
        },
        {
          title: 'Shadow-test live queries side by side',
          body: 'Send real search queries to both endpoints and verify hits, _formatted highlights, facets and ranking order before switching traffic.',
          availableNow: true,
        },
        {
          title: 'Switch the host and API key',
          body: 'Point the Meilisearch SDK at your SearchHQ pool or dedicated cluster URL. Keep Meilisearch running until you are completely confident.',
          availableNow: true,
        },
      ],
      differences: [
        'Vectors must be sent by the client. An index using Meilisearch auto-embedders needs vectors computed before upload.',
        'Built-in stemming via localizedAttributes supports English (Porter2), French, German, Spanish, Portuguese, Italian and Dutch alongside case/accent folding and CJK bigrams.',
        'Task objects are returned for full SDK compatibility, while writes apply immediately per collection rather than waiting in a global serial queue.',
        'Endpoints outside the covered list above are not implemented in the compatibility layer yet.',
      ],
    },
  },
]

export const ENGINE_IDS: EngineId[] = engines.map(engine => engine.id)

export function findEngine(id: string): Engine | null {
  return engines.find(engine => engine.id === id) ?? null
}
