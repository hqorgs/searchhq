/**
 * The comparison pages (/compare/{engine}) and migration pages
 * (/migrate/{engine}): Typesense and Meilisearch, whose APIs SearchHQ speaks,
 * and Algolia, whose API it does not.
 *
 * Two rules, both checked by tests/feature/marketing.test.ts:
 *
 * - No unverified measurements in prose: live reproducible numbers live on
 *   /benchmarks, so comparison rows focus strictly on architecture and
 *   capabilities.
 * - Both directions: every comparison highlights honestly where the other
 *   engine is ahead alongside why teams choose SearchHQ.
 */

export type EngineId = 'typesense' | 'meilisearch' | 'algolia'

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
  /** Whether its client library works with SearchHQ once the host and key are changed. */
  clientWorks: boolean
  comparison: {
    tagline: string
    body: string
    /** How it is built, in three short lines. */
    architecture: [string, string, string]
    sdkSwap: {
      title: string
      beforeLabel: string
      beforeCode: string
      afterLabel: string
      afterCode: string
    }
    /** The requests SearchHQ answers as this engine does. None where it does not speak its API. */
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
    /** What an address of the engine looks like, for the script. */
    sourceUrl: string
    /** The parts of the engine's API the compatible layer covers, or what the script moves where there is none. */
    covered: string[]
    /** What the engine calls things, and what they are here. */
    words?: [string, string][]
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
    clientWorks: true,
    comparison: {
      tagline: 'The same Typesense API, on an engine that keeps the index on disk.',
      body: 'Typesense holds the whole index in RAM and keeps a copy on disk to rebuild it from. zig-search works the other way round: immutable memory-mapped segments live on NVMe and stream through the OS page cache. SearchHQ speaks the Typesense API directly so switching is a two-line host and key swap.',
      architecture: ['Entire index pinned in process heap RAM', 'Full collection rebuild competes for heap memory', 'HTTP server only · managed RAM-tiered cloud'],
      sdkSwap: {
        title: 'Switch your Typesense client in two lines',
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
            { method: 'PUT', path: '/synonym_sets/{name}', note: 'One-way and multi-way synonyms, in sets as Typesense 30 has them' },
            { method: 'PUT', path: '/curation_sets/{name}', note: 'Pin or hide documents for a query, in sets as Typesense 30 has them' },
            { method: 'PATCH', path: '/collections/{name}', note: 'Say which synonym and curation sets a collection uses' },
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
          ours: 'Every request carries a strict deadline and returns the best results found so far, flagged as partial, instead of an empty timeout.',
        },
        {
          topic: 'High availability',
          theirs: 'A multi-node cluster that replicates with Raft.',
          ours: 'A single writer with read replicas that receive finished index segments. Multi-writer Raft clusters of three or five nodes are experimental, and not yet for data you cannot rebuild.',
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
          ours: 'Free shared pool for small apps, then a monthly plan. Dedicated clusters run in your own AWS, Hetzner, Google Cloud or DigitalOcean account: SearchHQ charges a fee per node-hour, and your provider bills you for the servers.',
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
        { title: 'You want search in your own cloud account', body: 'SearchHQ plans a tuned cluster for AWS, Hetzner, Google Cloud or DigitalOcean. You run it, your provider bills you for it, and your Typesense client stays.' },
      ],
    },
    migration: {
      tagline: 'Keep your Typesense client. Change the host and the key.',
      body: 'SearchHQ implements the Typesense HTTP API directly in zig-search so applications written for Typesense move over with a two-line configuration change.',
      sourceUrl: 'https://xyz.a1.typesense.net',
      covered: ['Collections', 'Document import (JSONL)', 'Search', 'multi_search', 'Aliases', 'API keys and HMAC scoped keys', 'Synonym sets', 'Curation sets', 'Presets', 'Stemming (stem + locale)'],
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
        'Synonyms and curation work as in Typesense 30: rules live in named sets (/synonym_sets and /curation_sets), and PATCH /collections/{name} says which sets a collection uses. The older /collections/{name}/synonyms and /collections/{name}/overrides answer 404, so move those rules into sets.',
        'A Raft cluster takes writes through the native API only. The Typesense-compatible API can search it, and its writes are refused.',
        'The shared pool is one service we run. For your own replicas, or to try an experimental Raft cluster, run zig-search yourself or on a dedicated cluster.',
        'Endpoints outside the covered list above are not implemented in the compatibility layer yet.',
      ],
    },
  },
  {
    id: 'meilisearch',
    name: 'Meilisearch',
    summary: 'Meilisearch is an open-source search engine that stores its indexes in a memory-mapped key-value store.',
    clientWorks: true,
    comparison: {
      tagline: 'The same Meilisearch API, on immutable segments.',
      body: 'Meilisearch and zig-search both keep the index on disk and read it through memory maps. They differ in storage and concurrency: Meilisearch mutates an LMDB key-value store through a serial task queue; zig-search writes immutable segments with background merges. SearchHQ speaks the Meilisearch API directly so switching takes two lines.',
      architecture: ['LMDB key-value store with serial task queue', 'Single-node default; enterprise sharding add-on', 'HTTP server only · document and search tier billing'],
      sdkSwap: {
        title: 'Switch your Meilisearch client in two lines',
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
          ours: 'Every request carries a strict deadline and returns the best results found so far, flagged as partial, instead of an empty timeout.',
        },
        {
          topic: 'High availability',
          theirs: 'Single-node by default, with sharding and replication available in enterprise setups.',
          ours: 'A single writer with read replicas that receive finished index segments. Multi-writer Raft clusters of three or five nodes are built in and experimental, not yet for data you cannot rebuild.',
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
          ours: 'Free shared pool for small apps, then a monthly plan. Dedicated clusters run in your own AWS, Hetzner, Google Cloud or DigitalOcean account: SearchHQ charges a fee per node-hour, and your provider bills you for the servers.',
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
        { title: 'You want read replicas without a licence', body: 'Replicas receive finished index segments and serve searches in other zones. They are part of the open-source engine.' },
        { title: 'You want search inside your own process', body: 'zig-search is also a library: run it from Zig, C or Bun with no server at all, on the same index format the server uses.' },
      ],
    },
    migration: {
      tagline: 'Keep your Meilisearch client. Change the host and the key.',
      body: 'SearchHQ implements the Meilisearch HTTP API directly in zig-search, including schemaless discovery, all fifteen settings endpoints, async tasks, highlighting and JWT tenant tokens.',
      sourceUrl: 'https://ms-prod.meilisearch.io',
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
        'A Raft cluster takes writes through the native API only. The Meilisearch-compatible API can search it, and its writes are refused.',
        'Task objects are returned for full SDK compatibility, while writes apply immediately per collection rather than waiting in a global serial queue.',
        'Endpoints outside the covered list above are not implemented in the compatibility layer yet.',
      ],
    },
  },
  {
    id: 'algolia',
    name: 'Algolia',
    summary: 'Algolia is a hosted search service.',
    clientWorks: false,
    comparison: {
      tagline: 'An open-source engine you can run yourself, with a free plan to start on.',
      body: 'Algolia is a closed-source service that you use over its API. SearchHQ runs zig-search, which is open source, on a shared pool or on your own machines. SearchHQ has no Algolia API, so Algolia’s client library does not work with it: your search calls have to be rewritten. A script moves your records and most of your settings.',
      architecture: ['A hosted service with a closed-source engine', 'A copy of the index for each other sort order', 'Billed by the searches you make and the records you store'],
      sdkSwap: {
        title: 'What changes in your search code',
        beforeLabel: 'Before · Algolia',
        beforeCode: `const client = algoliasearch('YourApplicationID', 'YourSearchOnlyKey')

const { results } = await client.search({
  requests: [{
    indexName: 'products',
    query: 'running shoes',
    filters: 'brand:Acme AND price < 100',
    facets: ['brand'],
  }],
})`,
        afterLabel: 'After · SearchHQ, with the Meilisearch client',
        afterCode: `const client = new Meilisearch({
  host: 'https://pool.searchhq.org',
  apiKey: 'searchhq_pk_your_search_only_key',
})

const { hits, facetDistribution } = await client.index('products')
  .search('running shoes', {
    filter: 'brand = Acme AND price < 100',
    facets: ['brand'],
  })`,
      },
      endpointParity: [],
      rows: [
        {
          topic: 'Where it runs',
          theirs: 'On Algolia’s servers only. You choose a region when you create an application.',
          ours: 'On a shared pool we run, on your own machine, or on servers in your own cloud account.',
        },
        {
          topic: 'Source code',
          theirs: 'The engine is closed source. The client and interface libraries are open source.',
          ours: 'The engine, zig-search, is open source under the MIT license.',
        },
        {
          topic: 'Client libraries',
          theirs: 'Its own libraries for many languages, and InstantSearch for building the interface.',
          ours: 'The Typesense and Meilisearch client libraries, plain HTTP, and two web components.',
        },
        {
          topic: 'Sort orders',
          theirs: 'Ranking is part of the index. Another order, such as lowest price first, is a replica of the index.',
          ours: 'One collection, with the order named in each search.',
        },
        {
          topic: 'Ranking',
          theirs: 'A list of criteria that settle ties one after another, followed by your custom ranking.',
          ours: 'Much the same idea: words matched, typos, how close the words are, which field, exactness, then the columns you name.',
        },
        {
          topic: 'Synonyms and rules',
          theirs: 'Synonyms of several kinds, and rules that pin, hide, filter, boost or show a banner.',
          ours: 'Synonyms that work one way or both ways, and rules that pin or hide documents. Banners stay in your own code.',
        },
        {
          topic: 'Vectors and hybrid search',
          theirs: 'Search that joins keywords and vectors, with vectors Algolia makes for you.',
          ours: 'Vector and hybrid search with vectors you send. SearchHQ does not make them.',
        },
        {
          topic: 'Per-user keys',
          theirs: 'Secured API keys, signed on your server, that carry filters.',
          ours: 'Typesense scoped keys and Meilisearch tenant tokens, signed on your server, that carry filters.',
        },
        {
          topic: 'Pricing model',
          theirs: 'Billed by use: the searches you make and the records you store.',
          ours: 'A free shared pool for small apps, then a monthly plan with searches included. For servers in your own cloud account you pay a fee per node-hour, and your provider bills you for the servers.',
        },
      ],
      ahead: [
        ...AHEAD_IN_COMMON,
        'Reports on what visitors search for and click, A/B tests, personalization and recommendations. SearchHQ counts searches, and reports queries for its own playground only.',
        'InstantSearch: ready-made interface parts for the web, iOS and Android. SearchHQ has two web components.',
        'Data centers in many regions, close to your visitors. The SearchHQ shared pool runs in one place.',
        'A crawler that fills an index from your web site. With SearchHQ you send the documents yourself.',
      ],
      reasons: [
        { title: 'You want to be able to run it yourself', body: 'The engine is open source. The search you use on the shared pool is the one you can start on your laptop, in your tests or on your own servers.' },
        { title: 'You need several sort orders', body: 'Name the order in each search instead of keeping a replica of the index for every one.' },
        { title: 'Your data has to stay in your own cloud account', body: 'SearchHQ plans a cluster for AWS, Hetzner, Google Cloud or DigitalOcean, and you run it there.' },
      ],
    },
    migration: {
      tagline: 'Move your records with a script, then rewrite your search calls.',
      body: 'SearchHQ has no Algolia API, so Algolia’s client library does not work with it. The script below copies the records and settings of an index. In your code, replace Algolia’s client with the Meilisearch or Typesense one, or with plain HTTP.',
      sourceUrl: 'https://YourApplicationID-dsn.algolia.net',
      covered: ['Records', 'Searchable attributes, in order', 'Attributes for faceting', 'Custom ranking', 'Places (_geoloc)'],
      words: [
        ['Index', 'Collection. The Meilisearch API calls it an index too.'],
        ['Record, with an `objectID`', 'Document. The script keeps `objectID` as the key.'],
        ['`searchableAttributes`', 'The fields of the collection, most important first'],
        ['`attributesForFaceting`', 'Columns, or `filterableAttributes` in the Meilisearch API'],
        ['`brand:Acme AND price < 100`', '`brand = Acme AND price < 100`'],
        ['Replica for a sort order', '`sort` in each search'],
        ['Synonyms', 'The same for one-way and two-way synonyms. There are no alternative corrections or placeholders.'],
        ['Rules that pin or hide', 'Curation rules, for searches through the Typesense API'],
        ['Rules that filter, boost or show a banner', 'Your own code'],
        ['Search-only API key', 'Search-only key'],
        ['Secured API key', 'Scoped key in the Typesense API, tenant token in the Meilisearch API'],
        ['Browse', 'Export'],
        ['Personalization, Recommend, A/B tests', 'Nothing comparable'],
      ],
      steps: [
        {
          title: 'Create a project and an admin key',
          body: 'Sign up and use the project you get, or create one. Make an admin key for the script and a search-only key for your site.',
          availableNow: true,
        },
        {
          title: 'Make an Algolia key that can read the index',
          body: 'In Algolia, create an API key with the browse and settings rights for the indexes you want to move. The script only reads from Algolia.',
          availableNow: true,
        },
        {
          title: 'Copy the records and settings',
          body: 'Run the script above for each index. Leave replicas out: they hold the same records in another order.',
          availableNow: true,
        },
        {
          title: 'Bring over synonyms and rules',
          body: 'Add your synonyms and the rules that pin or hide on the Relevance page, or through the Typesense API. Both work on the index the script made.',
          availableNow: true,
          example: { label: 'Typesense API', code: 'PUT /synonym_sets/products\n\n{"items":[{"id":"sneakers","synonyms":["sneakers","trainers","running shoes"]}]}' },
        },
        {
          title: 'Rewrite the search calls',
          body: 'Replace Algolia’s client with the Meilisearch one, which is the nearest match for an index the script made. Filters are written a little differently, and the order goes into the search.',
          availableNow: true,
          example: { label: 'Meilisearch API', code: 'POST /indexes/products/search\n\n{"q":"running shoes","filter":"brand = Acme AND price < 100","sort":["price:asc"],"facets":["brand"]}' },
        },
        {
          title: 'Compare the results, then switch',
          body: 'Send the searches your visitors make most to both, and compare what comes first. Keep Algolia up to date until you are content with the results.',
          availableNow: true,
        },
      ],
      differences: [
        'Algolia’s client library and InstantSearch do not work with SearchHQ as they are. Both speak Algolia’s own API.',
        'Clicks and conversions are not collected, so nothing learns from what visitors choose.',
        'Vectors must be sent by the client. SearchHQ does not make them from your text.',
        'A synonym or rule set in the Relevance page counts for searches through the Typesense API. The Meilisearch API has synonyms of its own, in the index settings, and no curation rules.',
        'The first results will not be in exactly the same order. The criteria are alike, but not the same.',
      ],
    },
  },
]

export const ENGINE_IDS: EngineId[] = engines.map(engine => engine.id)

export function findEngine(id: string): Engine | null {
  return engines.find(engine => engine.id === id) ?? null
}
