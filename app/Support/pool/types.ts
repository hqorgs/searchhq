import type { config } from '@stacksjs/config'

export type PoolTierId = keyof typeof config.searchhq.pool.tiers
export type StemLanguage = 'none' | 'en' | 'fr' | 'de' | 'es' | 'pt' | 'it' | 'nl'

export interface PoolQuota {
  tier: PoolTierId
  maxCollections: number
  maxDocuments: number
  searchesPerSecond: number
}

export interface NamespaceUsage {
  name: string
  max_collections: number
  max_documents: number
  searches_per_second: number
  collections: number
  documents: number
  usage: {
    searches: number
    documents_put: number
    documents_deleted: number
    bytes_in: number
    limited: number
  }
}

export interface CollectionSchemaInput {
  name: string
  id?: string
  fields: string[]
  stem?: StemLanguage
  columns?: Array<{ name: string, type: 'int' | 'float' | 'keyword' | 'geo' }>
  vectors?: Array<{ name: string, dims: number, metric?: 'cosine' | 'dot' | 'l2', quantization?: 'int8' | 'binary' }>
}

export interface CollectionInfo {
  name: string
  documents: number
  segments: number
  fresh: number
  removed: number
  id: string
  fields: string[]
  stem: StemLanguage
  columns: Array<{ name: string, type: string }>
}

export interface SearchQueryInput {
  q?: string
  fields?: string[]
  filter?: string
  sort?: string
  facets?: string[]
  limit?: number
  offset?: number
  typos?: number
  vector?: { field: string, values: number[], k?: number }
  hybrid?: { field: string, values: number[], k?: number, rrf_k?: number }
}

export interface SearchResponse {
  found: number
  hits: Array<{ id: string, score: number, document: Record<string, unknown> }>
  facets?: Record<string, Array<{ value: string, count: number }>>
  took_ms: number
  partial?: boolean
}

export interface SynonymRule {
  id: string
  root?: string
  synonyms: string[]
}

export interface CurationRule {
  id: string
  rule: { query: string, match: 'exact' | 'contains' }
  includes?: Array<{ id: string, position: number }>
  excludes?: Array<{ id: string }>
}
