/**
 * The shared zig-search pool, as the rest of the app uses it. The parts are in
 * `app/Support/pool/`: the connection, namespaces, collections and the
 * in-memory engine that stands in for the pool outside production.
 */
export * from './pool/collections'
export * from './pool/keys'
export { resetMemoryPool } from './pool/memory'
export * from './pool/namespaces'
export { configurePoolRuntime, engineError, getPoolRuntime, poolHealth, poolMode } from './pool/runtime'
export type { PoolHealth, PoolMode, PoolRuntimeOverride } from './pool/runtime'
export { RefusedSearch } from './pool/search'
export { validateStemLanguage } from './pool/stemming'
export type * from './pool/types'
