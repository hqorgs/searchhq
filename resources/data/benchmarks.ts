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
