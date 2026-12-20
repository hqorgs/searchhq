/**
 * Measured, reproducible benchmark data from `zig-search/bench/head-to-head.ts`
 * and `zig-search/bench/main.zig` (vector ANN). Every number below comes from
 * an actual recorded run with its exact hardware, dataset size and command.
 */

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
 * The full report is `mapshq-benchmark-2026-12-13.2.json` beside this file.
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
