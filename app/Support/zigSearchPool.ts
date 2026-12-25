/**
 * The shared zig-search pool, as the rest of the app uses it. The parts are in
 * `app/Support/pool/`: the connection, namespaces, collections and the
 * in-memory engine that stands in for the pool outside production.
 */
export * from './pool/collections'
export * from './pool/copy'
export * from './pool/keys'
export { resetMemoryPool } from './pool/memory'
export * from './pool/namespaces'
export { deleteCuration, deleteSynonym, importRules, listCurations, listSynonyms, upsertCuration, upsertSynonym } from './pool/rules'
export type { CollectionRules } from './pool/rules'
export { configurePoolRuntime, engineError, getPoolRuntime, poolHealth, poolMode } from './pool/runtime'
export type { PoolHealth, PoolMode, PoolRuntimeOverride } from './pool/runtime'
export { changeSchema, deleteDocumentsWhere } from './pool/schema'
export { RefusedSearch } from './pool/search'
export * from './pool/settings'
export { validateStemLanguage } from './pool/stemming'
export type * from './pool/types'
