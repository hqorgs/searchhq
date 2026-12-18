/**
 * The comparison pages (/compare/{engine}) and migration pages
 * (/migrate/{engine}) for the two engines SearchHQ offers a compatible API
 * for.
 *
 * Two rules, both checked by tests/feature/marketing.test.ts:
 *
 * - No measurements. zig-search is still being built and the head-to-head
 *   benchmark does not exist yet, so a row compares how each engine is
 *   designed, never how fast it is or how much memory it uses. The pages say
 *   that a benchmarks page will carry the numbers once they can be
 *   reproduced.
 * - Both directions. Each engine has an `ahead` list: what it does today that
 *   zig-search v1 will not, starting with the fact that it exists.
 *
 * What is said about Typesense and Meilisearch is their own documented
 * design. What is said about zig-search is its plan.
 */

export type EngineId = 'typesense' | 'meilisearch'

export interface ComparisonRow {
  topic: string
  /** The other engine, as its documentation describes it. */
  theirs: string
  /** zig-search, as planned. */
  ours: string
}

export interface MigrationStep {
  title: string
  body: string
  /** True for the steps that work on SearchHQ today. */
  availableNow?: boolean
  example?: { label: string, code: string }
}

export interface Engine {
  id: EngineId
  name: string
  /** One sentence on what the engine is. */
  summary: string
  comparison: {
    tagline: string
    body: string
    rows: ComparisonRow[]
    /** Where the other engine is ahead of zig-search v1. */
    ahead: string[]
    /** Why someone would still look at SearchHQ. */
    reasons: { title: string, body: string }[]
  }
  migration: {
    tagline: string
    body: string
    /** The parts of the engine's API the compatible layer is planned to cover. */
    covered: string[]
    steps: MigrationStep[]
    /** Behaviour that will differ after a move. */
    differences: string[]
  }
}

const AHEAD_IN_COMMON = [
  'It is a finished product you can run today. SearchHQ is not open yet.',
  'Years of production use, and the bug reports, tuning and documentation that come with them.',
]

export const engines: Engine[] = [
  {
    id: 'typesense',
    name: 'Typesense',
    summary: 'Typesense is an open-source search engine that keeps its index in memory.',
    comparison: {
      tagline: 'The same API, on an engine that keeps the index on disk.',
      body: 'Typesense holds the whole index in RAM and keeps a copy on disk to rebuild it from. zig-search is designed the other way round: the index is files on disk, read through the page cache. SearchHQ speaks the Typesense API so that choosing between them is not a rewrite.',
      rows: [
        {
          topic: 'Where the index lives',
          theirs: 'In memory. The machine needs enough RAM for the whole index.',
          ours: 'On disk, in immutable memory-mapped segments. Memory use is the page cache, so an index can be larger than RAM.',
        },
        {
          topic: 'Bulk import',
          theirs: 'Documents are indexed into the in-memory structures as they arrive.',
          ours: 'An import builds segments on disk with bounded memory, without a second copy of the index.',
        },
        {
          topic: 'Replacing a whole collection',
          theirs: 'Build a new collection beside the live one, then repoint an alias. Both are in RAM while they overlap.',
          ours: 'Build the new release beside the old one on disk, then switch the alias in one step.',
        },
        {
          topic: 'Prefix and typo matching',
          theirs: 'Prefix and fuzzy matching over in-memory tree indexes.',
          ours: 'A finite-state term dictionary per field, walked with Levenshtein automata. One- and two-letter prefixes are answered from precomputed lists.',
        },
        {
          topic: 'Ranking',
          theirs: 'A text match score, then the sort_by fields.',
          ours: 'One ranking pipeline (words matched, typos, proximity, field weight, exactness, custom sort) that text match and sort_by map onto.',
        },
        {
          topic: 'A query that runs out of time',
          theirs: 'A search cutoff setting stops the search and returns what was found.',
          ours: 'Every request carries a deadline and returns the best results found so far, flagged as partial.',
        },
        {
          topic: 'Text analysis and stemming',
          theirs: 'Locale-aware tokenization and Snowball stemming per field.',
          ours: 'Unicode case and accent folding, CJK bigrams, configurable separators and zero-allocation stemming (English Porter2, French, German, Spanish, Portuguese, Italian and Dutch), mapped from Typesense stem and locale options.',
        },
        {
          topic: 'High availability',
          theirs: 'A multi-node cluster that replicates with Raft.',
          ours: 'Multi-writer Raft consensus (three or five voters across availability zones with automatic leader election and transparent follower write forwarding) or a single writer with immutable segment-shipping read replicas.',
        },
        {
          topic: 'Vectors',
          theirs: 'Vector and hybrid search, with built-in embedding models or your own vectors.',
          ours: 'Memory-mapped HNSW with quantization, filtered search and hybrid search by rank fusion. Vectors come from the client.',
        },
        {
          topic: 'Running it inside your app',
          theirs: 'A server you run and call over HTTP.',
          ours: 'A server, and also a library: a Zig module, a C ABI and a Bun binding that run the engine in-process.',
        },
      ],
      ahead: [
        ...AHEAD_IN_COMMON,
        'Embeddings generated on the server from built-in or remote models. zig-search takes vectors from the client.',
        'Broader stemming dictionary coverage across dozens of locales. zig-search ships built-in stemmers for English (Porter2), French, German, Spanish, Portuguese, Italian and Dutch.',
        'Official client libraries in many languages, written for it. SearchHQ relies on those same clients through the compatible API.',
      ],
      reasons: [
        { title: 'Your index has outgrown the RAM you want to pay for', body: 'An in-memory index sets the size of the machine. An on-disk one does not need the whole index resident.' },
        { title: 'You publish whole new releases of a collection', body: 'Building the next release beside the live one is designed not to need room for both in memory.' },
        { title: 'You do not want to rewrite your search code', body: 'The Typesense-compatible API is planned to pass the same contract tests a Typesense driver passes.' },
      ],
    },
    migration: {
      tagline: 'Keep your Typesense client. Change the host and the key.',
      body: 'The Typesense-compatible API is planned so that an application written for Typesense talks to SearchHQ without code changes. This is the path as designed; the compatible API is not available yet.',
      covered: ['Collections', 'Document import', 'Search', 'multi_search', 'Aliases', 'API keys and scoped search keys', 'Synonyms', 'Curation (overrides)', 'Presets'],
      steps: [
        {
          title: 'Create a project and an admin key',
          body: 'Sign up, create a project for the application and make an admin key for it. This part works today.',
          availableNow: true,
        },
        {
          title: 'Export your collections from Typesense',
          body: 'Use Typesense’s own export. It streams a collection as JSON lines, which is the format the import takes.',
          example: { label: 'Typesense', code: 'GET /collections/products/documents/export' },
        },
        {
          title: 'Create the collections and import',
          body: 'Send the same collection schema and the exported file to SearchHQ, with the client you already use.',
          example: { label: 'Typesense-compatible API', code: 'POST /collections/products/documents/import?action=create\n\n{"id":"1","name":"Trail running shoes","price":120}\n{"id":"2","name":"Road running shoes","price":95}' },
        },
        {
          title: 'Run both and compare the results',
          body: 'Send your real queries to both and compare what comes back before any traffic moves. Ranking comes from one pipeline that text match and sort_by map onto, so check the queries you care about.',
        },
        {
          title: 'Switch the host',
          body: 'Point the client at your SearchHQ host with a search-only key. Keep Typesense running until you are satisfied, so going back is the same one-line change.',
        },
      ],
      differences: [
        'Vectors must be sent by the client. Fields that Typesense embeds for you need their vectors computed before import.',
        'Built-in stemming covers English (Porter2), French, German, Spanish, Portuguese, Italian and Dutch; other locales fall back to case and accent folding.',
        'Clusters support both multi-writer Raft consensus (three or five voters) and single-writer read replicas provisioned via ts-cloud.',
        'Parts of the Typesense API outside the list above are not planned for the first version.',
      ],
    },
  },
  {
    id: 'meilisearch',
    name: 'Meilisearch',
    summary: 'Meilisearch is an open-source search engine that stores its indexes in a memory-mapped key-value store.',
    comparison: {
      tagline: 'The same API, on an engine built from immutable segments.',
      body: 'Meilisearch and zig-search both keep the index on disk and read it through memory maps. They differ in what is on the disk: Meilisearch updates a key-value store in place, through a task queue; zig-search writes immutable segments and merges them in the background. SearchHQ speaks the Meilisearch API so that choosing between them is not a rewrite.',
      rows: [
        {
          topic: 'Where the index lives',
          theirs: 'On disk, in a memory-mapped key-value store (LMDB).',
          ours: 'On disk, in immutable memory-mapped segments with a write-ahead log and a small in-memory segment for fresh writes.',
        },
        {
          topic: 'Writes',
          theirs: 'Every write is an asynchronous task. You poll the task to learn when it has been applied.',
          ours: 'Writes go to the write-ahead log and are searchable from the in-memory segment. The compatible API still reports them as tasks.',
        },
        {
          topic: 'Replacing a whole index',
          theirs: 'Build a second index, then swap the two.',
          ours: 'Build the new release beside the old one on disk, then switch the alias in one step.',
        },
        {
          topic: 'Prefix and typo matching',
          theirs: 'Finite-state word dictionaries with typo tolerance, and a prefix database.',
          ours: 'A finite-state term dictionary per field, walked with Levenshtein automata. One- and two-letter prefixes are answered from precomputed lists.',
        },
        {
          topic: 'Ranking',
          theirs: 'An ordered list of ranking rules (words, typo, proximity, attribute, sort, exactness).',
          ours: 'One ranking pipeline (words matched, typos, proximity, field weight, exactness, custom sort) that the ranking rules map onto.',
        },
        {
          topic: 'A query that runs out of time',
          theirs: 'A search cutoff setting stops the search and returns what was found.',
          ours: 'Every request carries a deadline and returns the best results found so far, flagged as partial.',
        },
        {
          topic: 'Text analysis and stemming',
          theirs: 'Language-aware tokenization, stop words and stemming across many scripts.',
          ours: 'Unicode case and accent folding, CJK bigrams, configurable separators and zero-allocation stemming (English Porter2, French, German, Spanish, Portuguese, Italian and Dutch) stored in each segment and manifest.',
        },
        {
          topic: 'High availability',
          theirs: 'Single-node by default, with sharding and replication available in enterprise setups.',
          ours: 'Built-in multi-writer Raft consensus (three or five voters across availability zones with follower write forwarding) or single-writer segment-shipping read replicas.',
        },
        {
          topic: 'Multi-tenancy',
          theirs: 'Tenant tokens, signed by your backend, that carry a filter.',
          ours: 'A namespace per project inside the engine, hashed keys and scoped keys. Tenant tokens work through the compatible API.',
        },
        {
          topic: 'Vectors',
          theirs: 'Vector and hybrid search, with embedders configured on the index or your own vectors.',
          ours: 'Memory-mapped HNSW with quantization, filtered search and hybrid search by rank fusion. Vectors come from the client.',
        },
        {
          topic: 'Running it inside your app',
          theirs: 'A server you run and call over HTTP.',
          ours: 'A server, and also a library: a Zig module, a C ABI and a Bun binding that run the engine in-process.',
        },
      ],
      ahead: [
        ...AHEAD_IN_COMMON,
        'Embedders configured on the index, so documents and queries are embedded for you. zig-search takes vectors from the client.',
        'Language-aware morphological tokenizers for a wider set of scripts. zig-search folds case and accents, indexes CJK bigrams and ships built-in stemming for English, French, German, Spanish, Portuguese, Italian and Dutch.',
        'A long list of integrations and front-end libraries written for it. SearchHQ relies on those through the compatible API.',
        'A settings model many teams already know. SearchHQ accepts those settings, and anything outside the planned list is not in the first version.',
      ],
      reasons: [
        { title: 'You rebuild large indexes often', body: 'Segments are written once and switched in whole, so a rebuild is designed not to compete with the live index.' },
        { title: 'You want search inside the application', body: 'The embedded engine runs in-process with no service to operate.' },
        { title: 'You do not want to rewrite your search code', body: 'The Meilisearch-compatible API is planned to pass the same contract tests a Meilisearch driver passes.' },
      ],
    },
    migration: {
      tagline: 'Keep your Meilisearch client. Change the host and the key.',
      body: 'The Meilisearch-compatible API is planned so that an application written for Meilisearch talks to SearchHQ without code changes. This is the path as designed; the compatible API is not available yet.',
      covered: ['Indexes', 'Documents', 'Settings', 'Asynchronous tasks', 'Search', 'Multi-search', 'API keys', 'Tenant tokens'],
      steps: [
        {
          title: 'Create a project and an admin key',
          body: 'Sign up, create a project for the application and make an admin key for it. This part works today.',
          availableNow: true,
        },
        {
          title: 'Read your settings and documents from Meilisearch',
          body: 'Fetch each index’s settings and page through its documents with the API you already use.',
          example: { label: 'Meilisearch', code: 'GET /indexes/products/settings\nGET /indexes/products/documents?limit=1000&offset=0' },
        },
        {
          title: 'Create the indexes and add the documents',
          body: 'Send the same settings and documents to SearchHQ. Each call returns a task, as it does on Meilisearch.',
          example: { label: 'Meilisearch-compatible API', code: 'POST /indexes/products/documents\n\n[\n  { "id": 1, "name": "Trail running shoes", "price": 120 },\n  { "id": 2, "name": "Road running shoes", "price": 95 }\n]' },
        },
        {
          title: 'Run both and compare the results',
          body: 'Send your real queries to both and compare what comes back before any traffic moves. Your ranking rules map onto one ranking pipeline, so check the queries you care about.',
        },
        {
          title: 'Switch the host',
          body: 'Point the client at your SearchHQ host with a search-only key. Keep Meilisearch running until you are satisfied, so going back is the same one-line change.',
        },
      ],
      differences: [
        'Vectors must be sent by the client. An index that uses an embedder needs its vectors computed before import.',
        'Built-in stemming supports English (Porter2), French, German, Spanish, Portuguese, Italian and Dutch alongside case folding, accent folding and CJK bigrams; other script-specific tokenizers are not built in yet.',
        'Tasks are reported for compatibility, but a write does not wait in a queue behind other indexes’ work.',
        'Parts of the Meilisearch API outside the list above are not planned for the first version.',
      ],
    },
  },
]

export const ENGINE_IDS: EngineId[] = engines.map(engine => engine.id)

export function findEngine(id: string): Engine | null {
  return engines.find(engine => engine.id === id) ?? null
}
