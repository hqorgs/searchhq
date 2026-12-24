/**
 * Recorded runs of the harnesses in `zig-search/bench/`. Every number on
 * /benchmarks comes from here, with its hardware, dataset size and command.
 */

export interface EngineRun {
  engine: string
  version: string
  importDocsPerSec: number
  rssAfterImportMb: number
  diskMb: number
  /** 200 different searches, one after another. */
  mixed: { p50Ms: number, p95Ms: number }
  /** The same searches from 8 clients at once. */
  concurrentQps: number
  /** One document changed, until the engine reports it done. */
  liveUpsert: { p50Ms: number, p95Ms: number }
  queries: ReadonlyArray<{ label: string, p50Ms: number, p95Ms: number }>
}

/**
 * zig-search on each of its three APIs, Typesense and Meilisearch, one at a
 * time on one laptop with the same documents. Release builds, no result cache.
 * These are the tables in the README of zig-search at `harnessCommit`, which
 * rounds its numbers.
 */
export const engineComparison = {
  recordedOn: '2026-12-17',
  machine: { cpuModel: 'Apple M3 Pro', memoryGb: 18 },
  documents: 100_000,
  mixedQueries: 200,
  clients: 8,
  threads: 4,
  harnessCommit: '53bd2ed',
  reportUrl: 'https://github.com/zig-utils/zig-search/blob/53bd2ed/README.md#benchmarks-zig-search-vs-typesense--meilisearch',
  command: 'bun run bench/head-to-head.ts --docs 100000 --iters 40 --threads 4 --engines zig-search,zig-search-typesense,zig-search-meilisearch,typesense,meilisearch --markdown',
  zigSearch: {
    engine: 'zig-search',
    version: '0.1.1',
    importDocsPerSec: 154_097,
    rssAfterImportMb: 40.9,
    diskMb: 32.1,
    mixed: { p50Ms: 0.12, p95Ms: 0.85 },
    concurrentQps: 17_132,
    liveUpsert: { p50Ms: 3, p95Ms: 18.1 },
    queries: [
      { label: 'Exact phrase ("hopeman close")', p50Ms: 0.13, p95Ms: 0.19 },
      { label: 'Prefix ("hopeman")', p50Ms: 0.12, p95Ms: 0.13 },
      { label: 'One-letter prefix ("r")', p50Ms: 0.11, p95Ms: 0.13 },
      { label: 'Two-letter prefix ("ru")', p50Ms: 0.1, p95Ms: 0.12 },
      { label: 'Rare word + trailing letter ("hopeman c")', p50Ms: 0.08, p95Ms: 0.1 },
      { label: 'Common word + trailing letter ("rue d")', p50Ms: 0.25, p95Ms: 0.32 },
      { label: 'Common word (~12.5% of corpus: "rue")', p50Ms: 0.09, p95Ms: 0.1 },
      { label: 'Two common words ("rue street")', p50Ms: 0.33, p95Ms: 0.4 },
      { label: '1-typo multi-word ("hopman clse")', p50Ms: 0.09, p95Ms: 0.1 },
      { label: '2-typo long word ("friedrychstrasze")', p50Ms: 0.1, p95Ms: 0.14 },
      { label: 'Equality filter ("rue", country = FR)', p50Ms: 0.08, p95Ms: 0.1 },
      { label: 'Numeric range ("rue", importance 500..800)', p50Ms: 0.08, p95Ms: 0.1 },
      { label: 'Negation filter ("rue", country != FR)', p50Ms: 0.07, p95Ms: 0.07 },
      { label: 'Sorted ("rue", importance desc)', p50Ms: 0.1, p95Ms: 0.15 },
      { label: 'Facet low-card ("rue", country: 5 vals)', p50Ms: 0.08, p95Ms: 0.09 },
      { label: 'Facet high-card ("hopeman", city: ~36k vals)', p50Ms: 0.04, p95Ms: 0.07 },
      { label: 'Geo radius (15 km around Paris)', p50Ms: 0.07, p95Ms: 0.08 },
      { label: 'Geo distance sort (nearest to Copenhagen)', p50Ms: 0.11, p95Ms: 0.13 },
      { label: 'Deep pagination ("rue", offset=200)', p50Ms: 0.08, p95Ms: 0.09 },
    ],
  },
  zigSearchTypesense: {
    engine: 'zig-search',
    version: '0.1.1',
    importDocsPerSec: 132_535,
    rssAfterImportMb: 27.6,
    diskMb: 18.4,
    mixed: { p50Ms: 0.11, p95Ms: 0.53 },
    concurrentQps: 25_228,
    liveUpsert: { p50Ms: 3, p95Ms: 8.1 },
    queries: [
      { label: 'Exact phrase ("hopeman close")', p50Ms: 0.1, p95Ms: 0.15 },
      { label: 'Prefix ("hopeman")', p50Ms: 0.1, p95Ms: 0.13 },
      { label: 'One-letter prefix ("r")', p50Ms: 0.11, p95Ms: 0.15 },
      { label: 'Two-letter prefix ("ru")', p50Ms: 0.1, p95Ms: 0.14 },
      { label: 'Rare word + trailing letter ("hopeman c")', p50Ms: 0.08, p95Ms: 0.09 },
      { label: 'Common word + trailing letter ("rue d")', p50Ms: 0.16, p95Ms: 0.23 },
      { label: 'Common word (~12.5% of corpus: "rue")', p50Ms: 0.06, p95Ms: 0.07 },
      { label: 'Two common words ("rue street")', p50Ms: 0.26, p95Ms: 0.34 },
      { label: '1-typo multi-word ("hopman clse")', p50Ms: 0.05, p95Ms: 0.06 },
      { label: '2-typo long word ("friedrychstrasze")', p50Ms: 0.06, p95Ms: 0.09 },
      { label: 'Equality filter ("rue", country = FR)', p50Ms: 0.07, p95Ms: 0.08 },
      { label: 'Numeric range ("rue", importance 500..800)', p50Ms: 0.07, p95Ms: 0.08 },
      { label: 'Negation filter ("rue", country != FR)', p50Ms: 0.07, p95Ms: 0.11 },
      { label: 'Sorted ("rue", importance desc)', p50Ms: 0.1, p95Ms: 0.1 },
      { label: 'Facet low-card ("rue", country: 5 vals)', p50Ms: 0.08, p95Ms: 0.1 },
      { label: 'Facet high-card ("hopeman", city: ~36k vals)', p50Ms: 0.04, p95Ms: 0.06 },
      { label: 'Geo radius (15 km around Paris)', p50Ms: 0.06, p95Ms: 0.06 },
      { label: 'Geo distance sort (nearest to Copenhagen)', p50Ms: 0.1, p95Ms: 0.13 },
      { label: 'Deep pagination ("rue", offset=200)', p50Ms: 0.07, p95Ms: 0.07 },
    ],
  },
  zigSearchMeilisearch: {
    engine: 'zig-search',
    version: '0.1.1',
    importDocsPerSec: 133_751,
    rssAfterImportMb: 28,
    diskMb: 18,
    mixed: { p50Ms: 0.1, p95Ms: 0.55 },
    concurrentQps: 23_918,
    liveUpsert: { p50Ms: 2.9, p95Ms: 4.5 },
    queries: [
      { label: 'Exact phrase ("hopeman close")', p50Ms: 0.12, p95Ms: 0.14 },
      { label: 'Prefix ("hopeman")', p50Ms: 0.1, p95Ms: 0.11 },
      { label: 'One-letter prefix ("r")', p50Ms: 0.09, p95Ms: 0.12 },
      { label: 'Two-letter prefix ("ru")', p50Ms: 0.08, p95Ms: 0.09 },
      { label: 'Rare word + trailing letter ("hopeman c")', p50Ms: 0.07, p95Ms: 0.08 },
      { label: 'Common word + trailing letter ("rue d")', p50Ms: 0.16, p95Ms: 0.2 },
      { label: 'Common word (~12.5% of corpus: "rue")', p50Ms: 0.05, p95Ms: 0.07 },
      { label: 'Two common words ("rue street")', p50Ms: 0.25, p95Ms: 0.3 },
      { label: '1-typo multi-word ("hopman clse")', p50Ms: 0.05, p95Ms: 0.07 },
      { label: '2-typo long word ("friedrychstrasze")', p50Ms: 0.05, p95Ms: 0.07 },
      { label: 'Equality filter ("rue", country = FR)', p50Ms: 0.07, p95Ms: 0.07 },
      { label: 'Numeric range ("rue", importance 500..800)', p50Ms: 0.07, p95Ms: 0.08 },
      { label: 'Negation filter ("rue", country != FR)', p50Ms: 0.06, p95Ms: 0.07 },
      { label: 'Sorted ("rue", importance desc)', p50Ms: 0.16, p95Ms: 0.18 },
      { label: 'Facet low-card ("rue", country: 5 vals)', p50Ms: 0.07, p95Ms: 0.09 },
      { label: 'Facet high-card ("hopeman", city: ~36k vals)', p50Ms: 0.05, p95Ms: 0.05 },
      { label: 'Geo radius (15 km around Paris)', p50Ms: 0.05, p95Ms: 0.06 },
      { label: 'Geo distance sort (nearest to Copenhagen)', p50Ms: 0.1, p95Ms: 0.16 },
      { label: 'Deep pagination ("rue", offset=200)', p50Ms: 0.06, p95Ms: 0.06 },
    ],
  },
  typesense: {
    engine: 'Typesense',
    version: '30.2',
    importDocsPerSec: 25_839,
    rssAfterImportMb: 142.9,
    diskMb: 30.9,
    mixed: { p50Ms: 1.8, p95Ms: 14.5 },
    concurrentQps: 1007,
    liveUpsert: { p50Ms: 0.3, p95Ms: 1.2 },
    queries: [
      { label: 'Exact phrase ("hopeman close")', p50Ms: 0.33, p95Ms: 0.4 },
      { label: 'Prefix ("hopeman")', p50Ms: 0.38, p95Ms: 0.47 },
      { label: 'One-letter prefix ("r")', p50Ms: 10.9, p95Ms: 12 },
      { label: 'Two-letter prefix ("ru")', p50Ms: 7.1, p95Ms: 7.5 },
      { label: 'Rare word + trailing letter ("hopeman c")', p50Ms: 1.6, p95Ms: 2.3 },
      { label: 'Common word + trailing letter ("rue d")', p50Ms: 25.9, p95Ms: 26.9 },
      { label: 'Common word (~12.5% of corpus: "rue")', p50Ms: 6.9, p95Ms: 7.2 },
      { label: 'Two common words ("rue street")', p50Ms: 3.1, p95Ms: 3.4 },
      { label: '1-typo multi-word ("hopman clse")', p50Ms: 0.31, p95Ms: 0.4 },
      { label: '2-typo long word ("friedrychstrasze")', p50Ms: 0.32, p95Ms: 0.37 },
      { label: 'Equality filter ("rue", country = FR)', p50Ms: 3.7, p95Ms: 4.1 },
      { label: 'Numeric range ("rue", importance 500..800)', p50Ms: 14, p95Ms: 14.5 },
      { label: 'Negation filter ("rue", country != FR)', p50Ms: 7.7, p95Ms: 8 },
      { label: 'Sorted ("rue", importance desc)', p50Ms: 5.5, p95Ms: 6.1 },
      { label: 'Facet low-card ("rue", country: 5 vals)', p50Ms: 7.1, p95Ms: 7.5 },
      { label: 'Facet high-card ("hopeman", city: ~36k vals)', p50Ms: 0.41, p95Ms: 0.49 },
      { label: 'Geo radius (15 km around Paris)', p50Ms: 0.35, p95Ms: 0.39 },
      { label: 'Geo distance sort (nearest to Copenhagen)', p50Ms: 5.3, p95Ms: 6.4 },
      { label: 'Deep pagination ("rue", offset=200)', p50Ms: 7, p95Ms: 7.4 },
    ],
  },
  meilisearch: {
    engine: 'Meilisearch',
    version: '1.60.0',
    importDocsPerSec: 27_218,
    rssAfterImportMb: 236.6,
    diskMb: 92.7,
    mixed: { p50Ms: 0.9, p95Ms: 2.7 },
    concurrentQps: 5209,
    liveUpsert: { p50Ms: 2544.7, p95Ms: 3352.4 },
    queries: [
      { label: 'Exact phrase ("hopeman close")', p50Ms: 0.5, p95Ms: 0.72 },
      { label: 'Prefix ("hopeman")', p50Ms: 0.41, p95Ms: 0.57 },
      { label: 'One-letter prefix ("r")', p50Ms: 1.2, p95Ms: 1.5 },
      { label: 'Two-letter prefix ("ru")', p50Ms: 0.6, p95Ms: 0.8 },
      { label: 'Rare word + trailing letter ("hopeman c")', p50Ms: 0.42, p95Ms: 0.48 },
      { label: 'Common word + trailing letter ("rue d")', p50Ms: 0.74, p95Ms: 0.91 },
      { label: 'Common word (~12.5% of corpus: "rue")', p50Ms: 0.59, p95Ms: 0.69 },
      { label: 'Two common words ("rue street")', p50Ms: 0.64, p95Ms: 0.79 },
      { label: '1-typo multi-word ("hopman clse")', p50Ms: 0.4, p95Ms: 0.46 },
      { label: '2-typo long word ("friedrychstrasze")', p50Ms: 0.43, p95Ms: 0.53 },
      { label: 'Equality filter ("rue", country = FR)', p50Ms: 0.67, p95Ms: 0.76 },
      { label: 'Numeric range ("rue", importance 500..800)', p50Ms: 0.95, p95Ms: 1.2 },
      { label: 'Negation filter ("rue", country != FR)', p50Ms: 0.7, p95Ms: 0.83 },
      { label: 'Sorted ("rue", importance desc)', p50Ms: 0.57, p95Ms: 0.63 },
      { label: 'Facet low-card ("rue", country: 5 vals)', p50Ms: 0.67, p95Ms: 0.72 },
      { label: 'Facet high-card ("hopeman", city: ~36k vals)', p50Ms: 0.47, p95Ms: 0.59 },
      { label: 'Geo radius (15 km around Paris)', p50Ms: 1.8, p95Ms: 2.1 },
      { label: 'Geo distance sort (nearest to Copenhagen)', p50Ms: 2.1, p95Ms: 2.3 },
      { label: 'Deep pagination ("rue", offset=200)', p50Ms: 3, p95Ms: 3.4 },
    ],
  },
} satisfies Record<'zigSearch' | 'zigSearchTypesense' | 'zigSearchMeilisearch' | 'typesense' | 'meilisearch', EngineRun> & Record<string, unknown>

/** The vector index alone, called in the same process: `zig-search/bench/main.zig`. */
export const vectorRun = {
  generatedAt: '2026-12-17T21:50:41.873Z',
  cpuModel: 'Apple M3 Pro',
  command: 'zig build -j1 bench',
  dataset: '10,000 vectors of 128 dimensions, stored as int8',
  indexBytes: 2_946_498,
  bytesPerVector: 281,
  recallAt10: 0.9641,
  p50Us: 23.63,
  p99Us: 39.71,
  qps: 40_760,
} as const

export interface QueryBenchmarkRow {
  id: string
  label: string
  found: number
  p50Ms: number
  p95Ms: number
  p99Ms: number
  qps: number
}

export const benchmarkRun = {
  generatedAt: '2026-12-17T21:50:41.873Z',
  machine: {
    platform: 'darwin',
    arch: 'arm64',
    cpuCount: 11,
    cpuModel: 'Apple M3 Pro',
  },
  dataset: {
    name: 'synthetic-streets',
    documents: 25_000,
    iterationsPerQuery: 40,
    cacheEnabled: false,
    buildMode: 'Debug (single-client sequential HTTP)',
  },
  command: 'bun run bench/head-to-head.ts --docs 25000 --iters 40',
  zigSearch: {
    importTimeMs: 2057.77,
    importDocsPerSec: 12_149,
    rssBytes: 26_443_776,
    diskBytes: 2_333_362,
    queries: [
      { id: 'exact', label: 'Exact phrase ("hopeman close")', found: 1, p50Ms: 0.391, p95Ms: 0.445, p99Ms: 0.476, qps: 2538 },
      { id: 'prefix', label: 'Prefix ("hopeman")', found: 30, p50Ms: 0.307, p95Ms: 0.353, p99Ms: 0.421, qps: 3239 },
      { id: 'one_letter_last', label: 'One-letter last word ("hopeman c")', found: 30, p50Ms: 1.604, p95Ms: 1.677, p99Ms: 1.71, qps: 622 },
      { id: 'common_word', label: 'Common word ("rue")', found: 30, p50Ms: 0.293, p95Ms: 0.346, p99Ms: 0.396, qps: 3300 },
      { id: 'typo', label: 'Typo tolerance ("hopman clse")', found: 1, p50Ms: 0.519, p95Ms: 0.588, p99Ms: 0.598, qps: 1909 },
      { id: 'filtered', label: 'Filtered ("rue", country = FR)', found: 30, p50Ms: 0.311, p95Ms: 0.383, p99Ms: 0.409, qps: 3095 },
    ] satisfies QueryBenchmarkRow[],
  },
  vectorAnn: {
    command: 'zig build -j1 bench',
    dataset: '10,000 × 128d unit-sphere vectors (int8 quantized HNSW)',
    indexBytes: 2_946_498,
    bytesPerVector: 281,
    recallAt10: 0.9641,
    p50Us: 23.63,
    p99Us: 39.71,
    qps: 40_760,
  },
} as const

/**
 * The head-to-head harness (`zig-search/bench/head-to-head.ts --dataset`) on a
 * real MapsHQ index release: every street of release 2026-12-13.2, indexed by
 * zig-search (native and Typesense-compatible API) and by Typesense 30.2, one
 * engine at a time on the same 4 vCPU AWS instance, uncached, durable writes.
 * The full report is `public/benchmark-data/mapshq-2026-12-13.2.json`.
 */
export const mapshqRun = {
  generatedAt: '2026-12-20T09:24:45.136Z',
  release: '2026-12-13.2',
  machine: {
    provider: 'AWS us-west-2',
    instanceType: 'r7i.xlarge',
    cpuCount: 4,
    cpuModel: 'Intel(R) Xeon(R) Platinum 8488C',
    memoryGb: 30.8,
    platform: 'linux',
    arch: 'x64',
  },
  dataset: {
    name: 'mapshq-2026-12-13.2',
    documents: 15_245_182,
    files: ['streets-eu-central.jsonl', 'streets-eu-north.jsonl', 'streets-eu-south.jsonl', 'streets-eu-west.jsonl', 'streets-na-other.jsonl', 'streets-na-us.jsonl'],
  },
  config: {
    threads: 4,
    iterationsPerQuery: 40,
    mixedQueries: 200,
    concurrentRequests: 4000,
    cacheEnabled: false,
    durableSync: true,
  },
  harnessCommit: '622965b',
  command: 'bun run bench/head-to-head.ts --dataset streets-eu-central.jsonl,streets-eu-north.jsonl,streets-eu-south.jsonl,streets-eu-west.jsonl,streets-na-other.jsonl,streets-na-us.jsonl --dataset-name mapshq-2026-12-13.2 --engines zig-search,zig-search-typesense,typesense --threads 4 --iters 40 --concurrent-requests 4000',
  engines: [
    {
      engine: 'zig-search',
      version: '0.1.1',
      importTimeMs: 145350.66,
      importDocsPerSec: 104_886,
      rssAfterImportBytes: 1_473_650_688,
      rssAfterQueriesBytes: 2_089_299_968,
      peakRssBytes: 2_089_299_968,
      diskBytes: 2_813_957_914,
      binaryBytes: 3_487_448,
      startupMs: 27.6,
      queries: [
        { id: 'exact', label: 'Exact phrase ("hopeman close")', found: 2, verified: true, p50Ms: 0.094, p95Ms: 0.133, p99Ms: 0.351 },
        { id: 'prefix', label: 'Prefix ("hopeman")', found: 50, verified: false, p50Ms: 0.094, p95Ms: 0.107, p99Ms: 0.115 },
        { id: 'one_letter', label: 'One-letter prefix ("r")', found: 4_129_880, verified: true, p50Ms: 5.883, p95Ms: 6.17, p99Ms: 6.277 },
        { id: 'two_letter', label: 'Two-letter prefix ("ru")', found: 1_058_494, verified: true, p50Ms: 2.367, p95Ms: 2.731, p99Ms: 2.762 },
        { id: 'one_letter_last', label: 'Rare word + trailing letter ("hopeman c")', found: 8, verified: true, p50Ms: 0.128, p95Ms: 0.243, p99Ms: 0.546 },
        { id: 'common_trailing', label: 'Common word + trailing letter ("rue d")', found: 639_908, verified: true, p50Ms: 5.783, p95Ms: 5.906, p99Ms: 6.157 },
        { id: 'common_word', label: 'Common word ("rue")', found: 916_566, verified: true, p50Ms: 1.987, p95Ms: 2.292, p99Ms: 2.399 },
        { id: 'common_two', label: 'Two common words ("rue street")', found: 76, verified: true, p50Ms: 1.149, p95Ms: 1.305, p99Ms: 1.371 },
        { id: 'typo_1', label: '1-typo multi-word ("hopman clse")', found: 12, verified: true, p50Ms: 3.716, p95Ms: 3.822, p99Ms: 3.888 },
        { id: 'typo_2', label: '2-typo long word ("friedrychstrasze")', found: 765, verified: false, p50Ms: 4.629, p95Ms: 5.048, p99Ms: 5.161 },
        { id: 'filtered', label: 'Equality filter ("rue", country = FR)', found: 790_607, verified: true, p50Ms: 2.6, p95Ms: 2.748, p99Ms: 3.206 },
        { id: 'range_filter', label: 'Numeric range ("rue", importance 334833..535733)', found: 582_666, verified: true, p50Ms: 6.981, p95Ms: 7.239, p99Ms: 7.293 },
        { id: 'negation_filter', label: 'Negation filter ("rue", country != FR)', found: 125_959, verified: true, p50Ms: 5.746, p95Ms: 5.879, p99Ms: 5.981 },
        { id: 'sorted', label: 'Sorted ("rue", importance desc)', found: 916_566, verified: true, p50Ms: 4.363, p95Ms: 4.542, p99Ms: 4.593 },
        { id: 'faceted_low', label: 'Facet low-card ("rue", country)', found: 916_566, verified: true, p50Ms: 4.279, p95Ms: 4.563, p99Ms: 4.859 },
        { id: 'faceted_high', label: 'Facet high-card ("hopeman", city)', found: 50, verified: true, p50Ms: 0.085, p95Ms: 0.117, p99Ms: 0.159 },
        { id: 'geo_radius', label: 'Geo radius (15 km around Paris)', found: 32_900, verified: true, p50Ms: 7.365, p95Ms: 7.44, p99Ms: 7.464 },
        { id: 'geo_sort', label: 'Geo distance sort (nearest to Copenhagen)', found: 15_245_182, verified: true, p50Ms: 6.437, p95Ms: 6.69, p99Ms: 6.759 },
        { id: 'deep_page', label: 'Deep pagination ("rue", offset=200)', found: 916_566, verified: true, p50Ms: 2.705, p95Ms: 2.837, p99Ms: 2.887 },
      ],
      mixed: {
        p50Ms: 2.131,
        p95Ms: 8.271,
        p99Ms: 16.601,
      },
      concurrent: {
        clients: 8,
        requests: 4000,
        qps: 883,
        p95Ms: 24.725,
      },
      liveUpsert: {
        p50Ms: 3.662,
        p95Ms: 5.061,
      },
    },
    {
      engine: 'zig-search (Typesense API)',
      version: '0.1.1',
      importTimeMs: 150186.53,
      importDocsPerSec: 101_508,
      rssAfterImportBytes: 1_499_254_784,
      rssAfterQueriesBytes: 2_144_346_112,
      peakRssBytes: 2_144_346_112,
      diskBytes: 2_912_877_595,
      binaryBytes: 3_487_448,
      startupMs: 15.6,
      queries: [
        { id: 'exact', label: 'Exact phrase ("hopeman close")', found: 2, verified: true, p50Ms: 0.095, p95Ms: 0.123, p99Ms: 0.131 },
        { id: 'prefix', label: 'Prefix ("hopeman")', found: 50, verified: false, p50Ms: 0.111, p95Ms: 0.142, p99Ms: 0.377 },
        { id: 'one_letter', label: 'One-letter prefix ("r")', found: 4_129_880, verified: true, p50Ms: 5.686, p95Ms: 6.029, p99Ms: 6.081 },
        { id: 'two_letter', label: 'Two-letter prefix ("ru")', found: 1_058_494, verified: true, p50Ms: 2.267, p95Ms: 2.411, p99Ms: 2.479 },
        { id: 'one_letter_last', label: 'Rare word + trailing letter ("hopeman c")', found: 8, verified: true, p50Ms: 0.597, p95Ms: 0.75, p99Ms: 0.798 },
        { id: 'common_trailing', label: 'Common word + trailing letter ("rue d")', found: 639_908, verified: true, p50Ms: 6.806, p95Ms: 6.977, p99Ms: 7.041 },
        { id: 'common_word', label: 'Common word ("rue")', found: 916_566, verified: true, p50Ms: 1.865, p95Ms: 2.744, p99Ms: 3.091 },
        { id: 'common_two', label: 'Two common words ("rue street")', found: 76, verified: true, p50Ms: 0.858, p95Ms: 0.875, p99Ms: 0.975 },
        { id: 'typo_1', label: '1-typo multi-word ("hopman clse")', found: 12, verified: true, p50Ms: 3.436, p95Ms: 3.78, p99Ms: 3.98 },
        { id: 'typo_2', label: '2-typo long word ("friedrychstrasze")', found: 765, verified: false, p50Ms: 4.604, p95Ms: 4.748, p99Ms: 5.265 },
        { id: 'filtered', label: 'Equality filter ("rue", country = FR)', found: 790_607, verified: true, p50Ms: 2.309, p95Ms: 2.746, p99Ms: 2.792 },
        { id: 'range_filter', label: 'Numeric range ("rue", importance 334833..535733)', found: 582_666, verified: true, p50Ms: 7.14, p95Ms: 7.239, p99Ms: 7.374 },
        { id: 'negation_filter', label: 'Negation filter ("rue", country != FR)', found: 125_959, verified: true, p50Ms: 5.639, p95Ms: 5.737, p99Ms: 6.056 },
        { id: 'sorted', label: 'Sorted ("rue", importance desc)', found: 916_566, verified: true, p50Ms: 3.985, p95Ms: 4.274, p99Ms: 4.384 },
        { id: 'faceted_low', label: 'Facet low-card ("rue", country)', found: 916_566, verified: true, p50Ms: 4.37, p95Ms: 4.529, p99Ms: 4.563 },
        { id: 'faceted_high', label: 'Facet high-card ("hopeman", city)', found: 50, verified: true, p50Ms: 0.46, p95Ms: 0.722, p99Ms: 0.805 },
        { id: 'geo_radius', label: 'Geo radius (15 km around Paris)', found: 32_900, verified: true, p50Ms: 6.127, p95Ms: 6.525, p99Ms: 6.635 },
        { id: 'geo_sort', label: 'Geo distance sort (nearest to Copenhagen)', found: 15_245_182, verified: true, p50Ms: 6.376, p95Ms: 6.566, p99Ms: 6.718 },
        { id: 'deep_page', label: 'Deep pagination ("rue", offset=200)', found: 916_566, verified: true, p50Ms: 2.498, p95Ms: 2.599, p99Ms: 2.629 },
      ],
      mixed: {
        p50Ms: 2.275,
        p95Ms: 8.7,
        p99Ms: 18.175,
      },
      concurrent: {
        clients: 8,
        requests: 4000,
        qps: 868,
        p95Ms: 24.987,
      },
      liveUpsert: {
        p50Ms: 3.849,
        p95Ms: 4.322,
      },
    },
    {
      engine: 'Typesense',
      version: '30.2',
      importTimeMs: 574896.16,
      importDocsPerSec: 26_518,
      rssAfterImportBytes: 3_005_190_144,
      rssAfterQueriesBytes: 3_011_522_560,
      peakRssBytes: 3_766_513_664,
      diskBytes: 4_725_751_745,
      binaryBytes: 442_999_328,
      startupMs: 3123.7,
      queries: [
        { id: 'exact', label: 'Exact phrase ("hopeman close")', found: 2, verified: true, p50Ms: 1.128, p95Ms: 1.636, p99Ms: 1.739 },
        { id: 'prefix', label: 'Prefix ("hopeman")', found: 50, verified: false, p50Ms: 1.031, p95Ms: 1.517, p99Ms: 1.561 },
        { id: 'one_letter', label: 'One-letter prefix ("r")', found: 8010, verified: true, p50Ms: 3.301, p95Ms: 3.942, p99Ms: 4.021 },
        { id: 'two_letter', label: 'Two-letter prefix ("ru")', found: 549, verified: true, p50Ms: 1.078, p95Ms: 1.135, p99Ms: 1.193 },
        { id: 'one_letter_last', label: 'Rare word + trailing letter ("hopeman c")', found: 2, verified: true, p50Ms: 624.51, p95Ms: 628.167, p99Ms: 629.473 },
        { id: 'common_trailing', label: 'Common word + trailing letter ("rue d")', found: 254, verified: true, p50Ms: 4.259, p95Ms: 4.483, p99Ms: 4.538 },
        { id: 'common_word', label: 'Common word ("rue")', found: 898_100, verified: true, p50Ms: 225.779, p95Ms: 229, p99Ms: 229.988 },
        { id: 'common_two', label: 'Two common words ("rue street")', found: 76, verified: true, p50Ms: 2.778, p95Ms: 3.071, p99Ms: 3.141 },
        { id: 'typo_1', label: '1-typo multi-word ("hopman clse")', found: 7, verified: false, p50Ms: 5.313, p95Ms: 5.452, p99Ms: 5.538 },
        { id: 'typo_2', label: '2-typo long word ("friedrychstrasze")', found: 765, verified: false, p50Ms: 9.887, p95Ms: 10.808, p99Ms: 11.212 },
        { id: 'filtered', label: 'Equality filter ("rue", country = FR)', found: 776_286, verified: true, p50Ms: 318.248, p95Ms: 322.172, p99Ms: 323.261 },
        { id: 'range_filter', label: 'Numeric range ("rue", importance 334833..535733)', found: 577_496, verified: true, p50Ms: 5023.269, p95Ms: 5074.364, p99Ms: 5118.663 },
        { id: 'negation_filter', label: 'Negation filter ("rue", country != FR)', found: 122_229, verified: true, p50Ms: 308.722, p95Ms: 310.957, p99Ms: 311.761 },
        { id: 'sorted', label: 'Sorted ("rue", importance desc)', found: 898_100, verified: true, p50Ms: 454.719, p95Ms: 463.304, p99Ms: 479.571 },
        { id: 'faceted_low', label: 'Facet low-card ("rue", country)', found: 898_100, verified: true, p50Ms: 253.073, p95Ms: 257.218, p99Ms: 257.571 },
        { id: 'faceted_high', label: 'Facet high-card ("hopeman", city)', found: 50, verified: true, p50Ms: 1.06, p95Ms: 1.672, p99Ms: 1.991 },
        { id: 'geo_radius', label: 'Geo radius (15 km around Paris)', found: 32_900, verified: true, p50Ms: 85.624, p95Ms: 86.474, p99Ms: 86.719 },
        { id: 'geo_sort', label: 'Geo distance sort (nearest to Copenhagen)', found: 15_245_182, verified: true, p50Ms: 2528.689, p95Ms: 2675.847, p99Ms: 2687.718 },
        { id: 'deep_page', label: 'Deep pagination ("rue", offset=200)', found: 898_100, verified: true, p50Ms: 226.527, p95Ms: 230.438, p99Ms: 231.781 },
      ],
      mixed: {
        p50Ms: 14.606,
        p95Ms: 3776.504,
        p99Ms: 5170.422,
      },
      concurrent: {
        clients: 8,
        requests: 4000,
        qps: 6,
        p95Ms: 5741.4,
      },
      liveUpsert: {
        p50Ms: 6.995,
        p95Ms: 7.704,
      },
    },
  ],
} as const
