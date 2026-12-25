/**
 * The feature pages (/features and /features/{slug}) and the header's
 * Features menu: one entry per thing SearchHQ does, grouped into families.
 *
 * No entry states a speed, a memory figure or a comparison with numbers: those
 * belong to /benchmarks, beside the run they came from
 * (tests/feature/marketing.test.ts checks). Every example is sent to a real
 * engine by tests/feature/docs-samples.test.ts.
 */

export type FeatureFamilyId = 'search' | 'vectors' | 'engine' | 'api' | 'platform'

export interface FeatureExample {
  /** Which API the request is written for. */
  label: string
  /** The request, as a client would send it. */
  code: string
}

export interface Feature {
  slug: string
  family: FeatureFamilyId
  /** A Hugeicons class. */
  icon: string
  name: string
  tagline: string
  body: string
  /** What you get. */
  points: string[]
  /** How it is built. */
  how: string[]
  example?: FeatureExample
  /** Where it can be used today, when that is not both the open-source engine and the shared pool. */
  availability?: { ready: boolean, text: string }
}

export interface FeatureFamily {
  id: FeatureFamilyId
  icon: string
  title: string
  body: string
  features: Feature[]
}

const TYPESENSE = 'Typesense-compatible API'
const MEILISEARCH = 'Meilisearch-compatible API'

export const features: Feature[] = [
  // Search
  {
    slug: 'full-text-search',
    family: 'search',
    icon: 'i-hugeicons-search-01',
    name: 'Full-text search',
    tagline: 'Find documents by the words in them, ranked by how well they match.',
    body: 'Every text field is indexed word by word, so a query finds the documents that contain its terms and orders them by relevance. The index is built to stop early: it skips blocks of documents that cannot make the result page.',
    points: [
      'Search across several fields at once, each with its own weight.',
      'Results ordered by relevance, with your own sort as a tie-breaker.',
      'Exact and prefix matching on every searchable field.',
    ],
    how: [
      'An inverted index per field, with postings stored in bit-packed blocks of 128 documents and decoded with SIMD.',
      'Each block records its highest possible score, so the ranker skips blocks that cannot beat the current results (block-max WAND).',
      'The term dictionary is a finite-state transducer, which keeps it compact and fast to walk.',
    ],
    example: { label: TYPESENSE, code: 'GET /collections/products/documents/search?q=running+shoes&query_by=name,description' },
  },
  {
    slug: 'typo-tolerance',
    family: 'search',
    icon: 'i-hugeicons-text-check',
    name: 'Typo tolerance',
    tagline: 'A misspelled query still finds what the person meant.',
    body: 'People mistype. A query is matched against the terms within one or two edits of each word, so "runing shoes" finds running shoes, and exact matches still rank first.',
    points: [
      'One or two typos tolerated per word.',
      'Exact matches rank above corrected ones.',
      'Typos and prefixes are both resolved in the term dictionary, so they work together.',
    ],
    how: [
      'Typos are found by walking the term dictionary with a Levenshtein automaton, rather than generating every possible misspelling first.',
      'The number of typos is one of the ranking signals, so a closer match wins.',
    ],
    example: { label: TYPESENSE, code: 'GET /collections/products/documents/search?q=runing+shoes&query_by=name&num_typos=2' },
  },
  {
    slug: 'instant-search',
    family: 'search',
    icon: 'i-hugeicons-flash',
    name: 'Instant search',
    tagline: 'Results on every keystroke, from the first letter.',
    body: 'Search-as-you-type sends a query for each character, and the last word is always unfinished. The shortest prefixes are the hardest: one letter matches a large part of the index. SearchHQ is designed around that case.',
    points: [
      'Prefix matching on the last word of the query.',
      'One- and two-letter prefixes answered from lists prepared when the index is built.',
      'The same ranking as a full query, so results do not jump as the word is completed.',
    ],
    how: [
      'Documents are ordered by their static rank when a segment is built, so the best matches for a prefix come first.',
      'One- and two-letter prefixes keep a ready list of their top results, instead of being computed per request.',
      'Longer prefixes walk the term dictionary directly.',
    ],
    example: { label: MEILISEARCH, code: 'POST /indexes/products/search\n{ "q": "ru", "limit": 8 }' },
  },
  {
    slug: 'relevance-ranking',
    family: 'search',
    icon: 'i-hugeicons-ranking',
    name: 'Relevance and ranking',
    tagline: 'One ranking pipeline you can read and tune.',
    body: 'Results are ordered by a fixed sequence of signals, each breaking the ties the one before it left. You can weight fields, add your own sort, and see why a document ranked where it did.',
    points: [
      'Signals in order: words matched, typos, proximity, field weight, exactness, then your custom sort.',
      'Per-field weights, so a match in a title beats one in a body.',
      'Custom ranking on any numeric field, such as popularity or recency.',
    ],
    how: [
      'A single pipeline serves every API: the Typesense text match and sort model and the Meilisearch ranking rules are both mapped onto it.',
      'Proximity counts how close the query words are to each other in the document.',
    ],
    example: { label: TYPESENSE, code: 'GET /collections/products/documents/search?q=shoes&query_by=name,description&query_by_weights=4,1&sort_by=_text_match:desc,popularity:desc' },
  },
  {
    slug: 'filters-and-facets',
    family: 'search',
    icon: 'i-hugeicons-filter',
    name: 'Filters and facets',
    tagline: 'Narrow results by any field, and show the counts for each choice.',
    body: 'Filter by category, price range, availability or any other field, and get facet counts back so an interface can show how many results each option holds.',
    points: [
      'Filter on any field you mark as filterable.',
      'Facet counts for the current query, with the filters applied.',
      'Filters work with full-text, vector and hybrid queries alike.',
    ],
    how: [
      'Filterable fields are stored as columns beside the text index.',
      'Matching documents are held as roaring bitmaps, so filters combine with set operations and are applied before ranking.',
    ],
    example: { label: TYPESENSE, code: 'GET /collections/products/documents/search?q=shoes&query_by=name&filter_by=brand:=Acme%26%26price:<100&facet_by=brand,color' },
  },
  {
    slug: 'sorting-and-grouping',
    family: 'search',
    icon: 'i-hugeicons-sorting-01',
    name: 'Sorting and grouping',
    tagline: 'Order results your way, and fold duplicates into one.',
    body: 'Sort by relevance, by a field, or by both. Group results by a field so one product does not fill the page with its variants.',
    points: [
      'Sort by relevance, by a field, or by one and then the other.',
      'Group results by a field.',
      'Sorting and grouping combine with filters and facets.',
    ],
    how: [
      'Sortable and groupable fields are stored as columns, read without loading the documents.',
      'A custom sort is the last step of the ranking pipeline, or the first when you ask for it.',
    ],
    example: { label: TYPESENSE, code: 'GET /collections/products/documents/search?q=shoes&query_by=name&sort_by=price:asc&group_by=product_id&group_limit=1' },
  },
  {
    slug: 'geo-search',
    family: 'search',
    icon: 'i-hugeicons-location-01',
    name: 'Geo search',
    tagline: 'Find what is near a point or inside a box.',
    body: 'Store a location with each document, then filter to a radius or a bounding box and sort by distance. Text and geo conditions work in one query.',
    points: [
      'Filter within a radius of a point, or inside a bounding box.',
      'Sort by distance from a point.',
      'Combine with text search, filters and facets.',
    ],
    how: [
      'Locations are stored in the same column store as other filterable fields.',
      'Geo filters produce the same bitmaps as other filters, so they combine with them freely.',
    ],
    example: { label: MEILISEARCH, code: 'POST /indexes/stores/search\n{ "q": "coffee", "filter": "_geoRadius(48.8566, 2.3522, 2000)", "sort": ["_geoPoint(48.8566, 2.3522):asc"] }' },
  },
  {
    slug: 'synonyms-and-curation',
    family: 'search',
    icon: 'i-hugeicons-edit-02',
    name: 'Synonyms and curation',
    tagline: 'Teach search your vocabulary, and pin the results that matter.',
    body: 'Tell the engine that "sneakers" and "trainers" mean the same thing, and decide which documents lead for the queries you care most about.',
    points: [
      'Synonyms, so different words for one thing find the same documents.',
      'Pin or hide documents for a query.',
      'Saved search presets, so clients send a name instead of a long parameter list.',
    ],
    how: [
      'Synonyms are applied when the query is read, so a new one needs no reindexing.',
      'Synonyms and curation follow the sets of Typesense 30: each set has a name, and a collection says which sets it uses.',
    ],
    example: { label: TYPESENSE, code: 'PUT /synonym_sets/shoes\n{ "items": [{ "id": "sneakers", "synonyms": ["sneakers", "trainers", "running shoes"] }] }\n\nPATCH /collections/products\n{ "synonym_sets": ["shoes"] }' },
  },
  {
    slug: 'languages',
    family: 'search',
    icon: 'i-hugeicons-translate',
    name: 'Languages, stemming and text analysis',
    tagline: 'Case, accents, scripts and word stems handled identically at index and query time.',
    body: 'Text is normalised and stemmed the same way when it is indexed and when it is searched, so "running" matches "run", "Zürich" finds "zurich" and a query in Japanese finds Japanese text.',
    points: [
      'Zero-allocation stemming for English (Porter2), French, German, Spanish, Portuguese, Italian and Dutch.',
      'Unicode case folding, accent folding, stop words and configurable separators.',
      'Chinese, Japanese and Korean text indexed as bigrams, with numeric SKUs left unstemmed.',
    ],
    how: [
      'Analysis and in-place stemming run once per field value at indexing time and once per query with zero heap allocation.',
      'Each collection persists its stemmer choice in its segment footers and manifest, configurable via the Native API (text.stem), Typesense stem/locale field options, or CLI (--stem).',
    ],
    example: { label: 'Native API', code: 'PUT /v1/collections/articles\n{\n  "fields": ["title", "body"],\n  "text": { "stem": "en" }\n}' },
  },

  // Vectors
  {
    slug: 'vector-search',
    family: 'vectors',
    icon: 'i-hugeicons-ai-brain-01',
    name: 'Vector search',
    tagline: 'Find documents by meaning, using embeddings you supply.',
    body: 'Store an embedding with each document and search for its nearest neighbours. Use it for semantic search, recommendations and retrieval for language models.',
    points: [
      'Nearest-neighbour search on a vector field.',
      'Quantized vectors, to keep large indexes small.',
      'You send the vectors; the engine does not create embeddings.',
    ],
    how: [
      'An HNSW graph per vector field, memory-mapped from disk like the rest of the index.',
      'Vectors are quantized to 8-bit integers, with binary quantization as an option.',
    ],
    example: { label: TYPESENSE, code: 'POST /multi_search\n{ "searches": [{ "collection": "articles", "q": "*", "vector_query": "embedding:([0.12, -0.03, 0.88], k:10)" }] }' },
  },
  {
    slug: 'filtered-vector-search',
    family: 'vectors',
    icon: 'i-hugeicons-filter-horizontal',
    name: 'Filtered vector search',
    tagline: 'Nearest neighbours, but only among the documents that qualify.',
    body: 'A vector query usually comes with conditions: this tenant, this language, in stock. The filter is applied during the nearest-neighbour search, not after it.',
    points: [
      'Any filter that works on a text query works on a vector query.',
      'The result page is filled from documents that pass the filter.',
      'One filter syntax for every kind of search.',
    ],
    how: [
      'The filter is evaluated to a bitmap first, with the same machinery as full-text filters.',
      'The graph search consults that bitmap as it walks, so it does not return neighbours the filter would drop.',
    ],
    example: { label: TYPESENSE, code: 'POST /multi_search\n{ "searches": [{ "collection": "articles", "q": "*", "filter_by": "lang:=en", "vector_query": "embedding:([0.12, -0.03, 0.88], k:10)" }] }' },
  },
  {
    slug: 'hybrid-search',
    family: 'vectors',
    icon: 'i-hugeicons-git-merge',
    name: 'Hybrid search',
    tagline: 'Keyword and vector results combined in one ranked list.',
    body: 'Keyword search is exact about names and codes; vector search understands paraphrase. Hybrid search runs both and merges the two rankings.',
    points: [
      'One request returns one list, drawn from both kinds of match.',
      'Filters, facets and grouping apply to the combined results.',
      'Works with the vectors you already store.',
    ],
    how: [
      'The keyword and vector rankings are merged by rank fusion: a document near the top of either list ranks well in the result.',
    ],
    example: { label: MEILISEARCH, code: 'POST /indexes/articles/search\n{ "q": "how do I reset my password", "vector": [0.12, -0.03, 0.88], "hybrid": { "embedder": "default", "semanticRatio": 0.5 } }' },
  },

  // Engine
  {
    slug: 'on-disk-indexes',
    family: 'engine',
    icon: 'i-hugeicons-hard-drive',
    name: 'On-disk indexes',
    tagline: 'The index lives on disk, so it can be larger than memory.',
    body: 'Search engines that keep the whole index in RAM make you pay for memory as your data grows. SearchHQ keeps the index in files and lets the operating system cache the parts that are used.',
    points: [
      'An index can be larger than the memory of the machine it runs on.',
      'Memory use follows what is being searched, not the size of the data.',
      'A restart does not rebuild the index.',
    ],
    how: [
      'The index is a set of immutable segments, memory-mapped from disk.',
      'Memory in use is the page cache; the engine holds only a small in-memory segment for fresh writes.',
      'Documents are kept in a block-compressed store beside the index.',
    ],
  },
  {
    slug: 'bulk-import',
    family: 'engine',
    icon: 'i-hugeicons-upload-04',
    name: 'Bulk import',
    tagline: 'Load a large dataset without needing a second copy in memory.',
    body: 'Importing millions of documents should not need a machine twice the size of the one that serves them. Imports build the index in pieces, with a fixed memory budget.',
    points: [
      'Import newline-delimited JSON in one request or many.',
      'Memory use during an import is bounded, whatever the size of the data.',
      'The collection stays searchable while an import runs.',
    ],
    how: [
      'An import writes new segments to disk as it goes, rather than building the whole index in memory.',
      'Background merges combine small segments into larger ones afterwards.',
    ],
    example: { label: TYPESENSE, code: 'POST /collections/products/documents/import?action=upsert\n{"id": "1", "name": "Trail runner", "price": 89}\n{"id": "2", "name": "Road runner", "price": 99}' },
  },
  {
    slug: 'atomic-swaps',
    family: 'engine',
    icon: 'i-hugeicons-exchange-01',
    name: 'Atomic swaps',
    tagline: 'Rebuild an index beside the live one and switch in one step.',
    body: 'When you reindex from scratch, searches should keep hitting the old data until the new index is complete. Collections sit behind aliases, and repointing an alias is a single operation.',
    points: [
      'Build a new version of a collection while the current one serves traffic.',
      'Switch every client to it at once by moving an alias.',
      'Switch back the same way if the new data is wrong.',
    ],
    how: [
      'A new collection is built on disk next to the live one, so it does not compete for the same memory.',
      'An alias is a name that points at a collection; searches resolve it per request.',
    ],
    example: { label: TYPESENSE, code: 'PUT /aliases/products\n{ "collection_name": "products_2026_12_16" }' },
  },
  {
    slug: 'live-writes',
    family: 'engine',
    icon: 'i-hugeicons-database-sync-01',
    name: 'Live writes',
    tagline: 'Add, update and delete documents while search keeps running.',
    body: 'A document you write is searchable without a rebuild, and a write the server has acknowledged is not lost if the process stops.',
    points: [
      'Create, update, upsert and delete single documents or batches.',
      'Acknowledged writes survive a crash.',
      'No downtime or lock on the collection while writing.',
    ],
    how: [
      'Writes go to a write-ahead log and a small in-memory segment first.',
      'The in-memory segment is flushed to an immutable segment on disk, and segments are merged in the background.',
      'Deletes are recorded in a bitmap and applied when segments merge.',
    ],
    example: { label: MEILISEARCH, code: 'POST /indexes/products/documents\n[{ "id": 3, "name": "Trail runner", "price": 89 }]' },
  },
  {
    slug: 'snapshots-and-backups',
    family: 'engine',
    icon: 'i-hugeicons-cloud-saving-done-01',
    name: 'Snapshots and backups',
    tagline: 'A point-in-time copy of an index, stored off the machine.',
    body: 'Snapshots are cheap because segments never change once written. Backups go to object storage, away from the machine that serves the index.',
    points: [
      'Take a snapshot without pausing writes or searches.',
      'Backups kept in S3-compatible object storage.',
      'Restores are rehearsed, not assumed.',
    ],
    how: [
      'A snapshot is a set of hard links to the current segments, so it takes no extra space until the index changes.',
    ],
  },
  {
    slug: 'deadlines',
    family: 'engine',
    icon: 'i-hugeicons-timer-02',
    name: 'Deadlines and load control',
    tagline: 'A slow query returns what it found, not an error.',
    body: 'Every request has a time budget. When a query runs out of time it returns the best results found so far, marked as partial, so an interface never shows an empty timeout.',
    points: [
      'A per-request deadline you can set.',
      'Partial results carry a flag, so you can tell them apart.',
      'Under heavy load the server sheds work in a controlled way instead of slowing every request.',
    ],
    how: [
      'The ranker checks the deadline as it works and stops with its current results.',
      'Admission control limits how much work is accepted at once.',
      'A result cache answers repeated queries without running them again.',
    ],
  },

  // API
  {
    slug: 'typesense-api',
    family: 'api',
    icon: 'i-hugeicons-plug-01',
    name: 'Typesense-compatible API',
    tagline: 'Point your Typesense client at SearchHQ.',
    body: 'If your application already talks to Typesense, it should not need rewriting. SearchHQ implements the Typesense HTTP API, so a Typesense client can be pointed at it.',
    points: [
      'Collections, document import, search and multi-search.',
      'Aliases, API keys and scoped search keys.',
      'Synonyms, curation and presets.',
    ],
    how: [
      'The compatibility layer translates each Typesense request into the engine\'s own operations.',
      'It is tested against the same contract suite Stacks uses for its Typesense driver.',
    ],
    example: { label: TYPESENSE, code: 'POST /multi_search\nX-TYPESENSE-API-KEY: searchhq_pk_…\n{ "searches": [{ "collection": "products", "q": "shoes", "query_by": "name" }] }' },
  },
  {
    slug: 'meilisearch-api',
    family: 'api',
    icon: 'i-hugeicons-plug-02',
    name: 'Meilisearch-compatible API',
    tagline: 'Point your Meilisearch client at SearchHQ.',
    body: 'SearchHQ also implements the Meilisearch HTTP API, including its asynchronous tasks, so a Meilisearch client can be pointed at it.',
    points: [
      'Indexes, documents and settings.',
      'Asynchronous tasks for writes and settings changes.',
      'Search, multi-search, API keys and tenant tokens.',
    ],
    how: [
      'The compatibility layer maps Meilisearch\'s ranking rules onto the engine\'s ranking pipeline.',
      'It is tested against the same contract suite Stacks uses for its Meilisearch driver.',
    ],
    example: { label: MEILISEARCH, code: 'POST /indexes/products/search\nAuthorization: Bearer searchhq_pk_…\n{ "q": "shoes", "filter": "price < 100", "facets": ["brand"] }' },
  },
  {
    slug: 'native-api',
    family: 'api',
    icon: 'i-hugeicons-api',
    name: 'Native API',
    tagline: 'One API for everything the engine can do.',
    body: 'The native API exposes every feature directly, including the ones the compatibility layers have no words for, such as per-request deadlines and partial results.',
    points: [
      'Full-text, vector and hybrid search through one endpoint.',
      'Namespaces, keys, quotas and usage for multi-tenant applications.',
      'The compatibility layers are built on it, so nothing is second-class.',
    ],
    how: [
      'Requests are parsed without copying, and served by one event loop per CPU core.',
      'The API reference is in the documentation, and the control plane has an OpenAPI description.',
    ],
  },
  {
    slug: 'embedded',
    family: 'api',
    icon: 'i-hugeicons-package',
    name: 'Embedded engine',
    tagline: 'Run the same engine inside your own process.',
    body: 'zig-search is open source and can be used as a library, with no server at all. Develop and test against the engine you run in production.',
    availability: { ready: true, text: 'Available now in open-source zig-search.' },
    points: [
      'A Zig module, a C library and a binding for Bun.',
      'The same index format as the hosted service.',
      'A Stacks search driver that runs the engine in-process or talks to a server.',
    ],
    how: [
      'The engine is one static library with a stable C interface.',
      'The Bun binding calls it through FFI, so a Stacks application can search without a separate service.',
    ],
  },
  {
    slug: 'web-component',
    family: 'api',
    icon: 'i-hugeicons-browser',
    name: 'Embeddable web components',
    tagline: 'Drop a Shadow DOM search modal or inline bar into any site with standard HTML.',
    body: 'Publish search UI straight into plain HTML, Stacks, React, Vue, Svelte or Astro without pulling in a framework runtime. Both custom elements speak the Native, Typesense and Meilisearch APIs directly from the browser.',
    points: [
      'Top-layer dialog command palette that escapes sticky blurred headers without backdrop clipping.',
      'Inline instant-search bar with suggestion chips, stemming toggle and keyboard navigation.',
      'Automatic light and dark theme syncing plus CSS custom properties and composed DOM events.',
    ],
    how: [
      'Authored as STX web components and compiled with Stacks into an immutable hosted bundle with integrity hashes.',
      'Shadow DOM isolates styles from the host page while custom events bubble out to any application framework.',
    ],
    example: {
      label: 'HTML',
      code: '<script type="module" src="https://searchhq.org/searchhq-elements.js"></script>\n<searchhq-search endpoint="https://pool.searchhq.org" collection="docs" api-key="searchhq_pk_..."></searchhq-search>',
    },
  },

  // Platform
  {
    slug: 'shared-pool',
    family: 'platform',
    icon: 'i-hugeicons-cloud',
    name: 'Shared pool',
    tagline: 'Start searching as soon as you sign up.',
    body: 'A project on the shared pool gets its own namespace on machines SearchHQ runs. There is nothing to provision, and your data is separated from every other project inside the engine.',
    points: [
      'A namespace is created the moment a project is.',
      'Quotas and rate limits apply per project, so a busy neighbour does not use your share.',
      'The same APIs as a dedicated cluster.',
    ],
    how: [
      'Isolation is built into the engine: each project is a namespace with its own keys, quotas and usage counters.',
      'Search requests go straight to the engine and do not pass through the dashboard\'s servers.',
    ],
  },
  {
    slug: 'dedicated-clusters',
    family: 'platform',
    icon: 'i-hugeicons-server-stack-01',
    name: 'Dedicated clusters',
    tagline: 'Your own machines, in the region you choose.',
    body: 'When you need predictable capacity or your data must stay in one place, run a cluster that serves only you. Choose its size and region, and plan a change when you need one.',
    points: [
      'Pick a provider, a size and a region, and get the plan for that cluster.',
      'Plan a resize or a replacement from the dashboard.',
      'A status page for each cluster.',
    ],
    how: [
      'A cluster is one writer with read replicas, each with its own address and TLS certificate.',
      'The plan lists the machines, the commands and the cloud permissions. You run it in your account; SearchHQ does not create machines yet.',
    ],
    availability: { ready: false, text: 'Opens with the paid plans. The engine itself runs on your own machines today.' },
  },
  {
    slug: 'api-keys',
    family: 'platform',
    icon: 'i-hugeicons-key-01',
    name: 'API keys',
    tagline: 'Admin, search-only and scoped keys for every project.',
    body: 'Give each part of your system the least access it needs. A browser gets a key that can only search; an indexer gets one that can only write to its collection.',
    points: [
      'Admin keys for servers, search-only keys safe to publish in a browser, and scoped keys limited to chosen actions and collections.',
      'Give a key an expiry, and rotate it with an overlap so nothing stops working.',
      'Typesense scoped search keys and Meilisearch tenant tokens for per-user restrictions.',
    ],
    how: [
      'The full key is shown once. SearchHQ\'s own database keeps a one-way hash and a short hint; the search engine keeps a copy of the key, because scoped keys and tenant tokens are signed with it.',
      'Every key change is recorded in your team\'s audit log.',
      'Searches a second are limited per project, across all of its keys.',
    ],
  },
  {
    slug: 'replicas-and-failover',
    family: 'platform',
    icon: 'i-hugeicons-copy-01',
    name: 'Raft consensus, replicas and failover',
    tagline: 'Read replicas across availability zones, and experimental multi-writer Raft clusters.',
    body: 'Run a single writer with read replicas that receive finished index segments. A three- or five-node Raft quorum, where every node serves reads and forwards writes to the elected leader, is there to try: it is experimental, and not yet for data you cannot rebuild.',
    points: [
      'Multi-writer Raft consensus with automatic leader election, log replication and transparent follower write forwarding.',
      'Crash-safe CRC32 persisted Raft state and private VPC isolation for /v1/raft/* endpoints.',
      'Optional single-writer mode with immutable .zseg segment shipping for read-heavy topologies.',
    ],
    how: [
      'In Raft mode, voters communicate over the private VPC via /v1/raft/vote and /v1/raft/append, committing writes only after a majority quorum persists the log entry.',
      'Any follower that receives a write transparently forwards or redirects to the active leader, and if the leader is lost, a remaining voter with an up-to-date log wins election automatically.',
      'In single-writer mode, replicas pull finished immutable segments over the private VPC.',
    ],
    availability: { ready: true, text: 'Read replicas are available now in open-source zig-search, on your own machines. Raft clusters are experimental.' },
    example: { label: 'Native API (private VPC)', code: 'GET /v1/raft/status\n{ "node_id": 1, "role": "leader", "term": 4, "commit_index": 1280, "quorum_size": 2 }' },
  },
  {
    slug: 'teams-and-projects',
    family: 'platform',
    icon: 'i-hugeicons-user-group',
    name: 'Teams and projects',
    tagline: 'Organise work by project, and give each person the right role.',
    body: 'A team holds your projects, keys and members. Invite colleagues as admins, members or viewers, and see who changed what.',
    points: [
      'A project per application or environment, each with its own keys.',
      'Roles that separate looking from changing.',
      'An audit log of key, project and member changes.',
    ],
    how: [
      'Every request to the dashboard\'s API is checked against the member\'s role.',
      'Audit entries are append-only: nothing edits or deletes one.',
    ],
  },
  {
    slug: 'analytics',
    family: 'platform',
    icon: 'i-hugeicons-chart-line-data-01',
    name: 'Search analytics',
    tagline: 'See how much your project is searched, and test what it finds.',
    body: 'Knowing which queries return nothing tells you what to add or which synonym is missing. The dashboard counts every search your project serves. If you turn it on, our search widget also reports what visitors search for and open.',
    points: [
      'Searches a day for each project, through any API.',
      'What visitors search for in the widget, what found nothing, and which results they open.',
      'Your most frequent playground queries, the ones that found nothing, and how long they took.',
      'Usage against your plan.',
    ],
    how: [
      'The engine keeps a search counter per project, which the dashboard reads every five minutes. It does not report the text of API searches.',
      'With analytics turned on in the widget, the visitor\'s browser reports each search it finished. We keep counts by day and nothing about the visitor.',
    ],
  },
]

/** Every feature's path segment, for the sitemap and tests. */
export const FEATURE_SLUGS: readonly string[] = features.map(feature => feature.slug)

const FAMILIES: Array<Omit<FeatureFamily, 'features'>> = [
  { id: 'search', icon: 'i-hugeicons-search-01', title: 'Search', body: 'Full-text search with typo tolerance, filters, facets and ranking you control.' },
  { id: 'vectors', icon: 'i-hugeicons-ai-brain-01', title: 'Vectors', body: 'Semantic and hybrid search on the embeddings you store.' },
  { id: 'engine', icon: 'i-hugeicons-hard-drive', title: 'Engine', body: 'An index that lives on disk, takes writes while it serves, and swaps atomically.' },
  { id: 'api', icon: 'i-hugeicons-api', title: 'APIs', body: 'A native API, plus Typesense- and Meilisearch-compatible ones.' },
  { id: 'platform', icon: 'i-hugeicons-cloud', title: 'Platform', body: 'A shared pool or your own cluster, with keys, teams and analytics.' },
]

export const featureFamilies: FeatureFamily[] = FAMILIES.map(family => ({
  ...family,
  features: features.filter(feature => feature.family === family.id),
}))

export function findFeature(slug: string): { feature: Feature, family: FeatureFamily } | null {
  for (const family of featureFamilies) {
    const feature = family.features.find(candidate => candidate.slug === slug)
    if (feature)
      return { feature, family }
  }
  return null
}
