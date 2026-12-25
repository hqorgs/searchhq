import type { config } from '@stacksjs/config'

/** The plans on sale, and the Admin plan of app/Support/plans.ts. */
export type PoolTierId = keyof typeof config.searchhq.pool.tiers | 'admin'
export type StemLanguage = 'none' | 'en' | 'fr' | 'de' | 'es' | 'pt' | 'it' | 'nl'

export interface PoolQuota {
  tier: PoolTierId
  /** 0 is no limit, here and below. */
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

export type ColumnType = 'int' | 'float' | 'keyword' | 'geo'

export interface CollectionSchemaInput {
  name: string
  id?: string
  fields: string[]
  stem?: StemLanguage
  columns?: Array<{ name: string, type: ColumnType }>
  vectors?: Array<{ name: string, dims: number, metric?: 'cosine' | 'dot' | 'l2', quantization?: 'int8' | 'binary' }>
  /** How the engine splits text, beside `stem`: as it describes another collection, to make the same one. */
  text?: Record<string, unknown>
}

/** The text fields and columns a collection is to have. */
export interface SchemaChange {
  fields: string[]
  columns: Array<{ name: string, type: ColumnType }>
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
  vectors?: Array<{ name: string, dims: number }>
}

/** Another name for a collection, which can move to a new one. */
export interface CollectionAlias { alias: string, collection: string }

/** Search parameters under a name, for `?preset=` in the Typesense API. */
export interface SearchPreset { name: string, value: Record<string, unknown> }

/** Words a Typesense search leaves out, for `?stopwords=`. */
export interface StopwordSet { id: string, locale?: string, stopwords: string[] }

/**
 * Which of the engine's search APIs answers. Both read the same collection,
 * but only `typesense` applies synonyms and curations and can search a choice
 * of `fields`, and only `native` does vector and hybrid search. Each has its
 * own filter syntax: `city = Paris` and `city:=Paris`.
 */
export type SearchApi = 'native' | 'typesense'

export interface SearchQueryInput {
  api?: SearchApi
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

export interface SearchHit {
  id: string
  /** Higher is better. Null for a native text search, which ranks by `ranking`, best first. */
  score: number | null
  /** What a native text search compared, in this order; lower is better. */
  ranking?: Record<string, number>
  /** A curation put it here. */
  curated?: boolean
  document: Record<string, unknown>
}

export interface SearchResponse {
  found: number
  hits: SearchHit[]
  facets?: Record<string, Array<{ value: string, count: number }>>
  took_ms: number
  partial?: boolean
}

export interface UpsertResult {
  put: number
  /** Not stored because of the document itself, such as a missing id. */
  failed: number
  /** Not stored because the project is at its plan's document limit. */
  refused: number
  errors: Array<{ line: number, error: string }>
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
