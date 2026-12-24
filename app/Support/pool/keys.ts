import { createHash } from 'node:crypto'
import { HttpError } from '@stacksjs/error-handling'
import { memKeys } from './memory'
import { engineFetch, enginePathPart, getPoolRuntime, isLivePool } from './runtime'

/**
 * A project's API keys as the engine holds them. Customers' requests go
 * straight to the engine, never through this app, so a key works only once
 * the engine has it and stops only when the engine drops it.
 */

/**
 * What a key may do on the engine, which has three roles and nothing between:
 *
 * - `search`: search, and list and describe collections.
 * - `write`: that, and read, add, change and delete documents.
 * - `admin`: that, and collections, aliases, synonyms, curations and keys.
 */
export type EngineRole = 'search' | 'write' | 'admin'

/** The Typesense actions the engine reads each role from. */
const ROLE_ACTIONS: Record<EngineRole, string[]> = {
  search: ['documents:search', 'collections:get', 'collections:list'],
  write: ['documents:*', 'collections:get', 'collections:list'],
  admin: ['*'],
}

export interface EngineKey { id: string, namespace: string }

/** The engine names a key by the start of its hash, so the hash the app stores names it too. */
export function engineKeyId(keyHash: string): string {
  return keyHash.slice(0, 12)
}

export function hashKey(plaintext: string): string {
  return createHash('sha256').update(plaintext).digest('hex')
}

export interface EngineKeyInput {
  plaintext: string
  role: EngineRole
  /** Names, or prefixes ending in `*`. Empty is every collection. */
  collections: string[]
  expiresAt: Date | null
  description: string
}

/** Make the engine accept a key in this namespace. */
export async function registerEngineKey(namespace: string, key: EngineKeyInput): Promise<void> {
  const collections = key.collections.length ? key.collections : ['*']
  if (!isLivePool()) {
    const id = engineKeyId(hashKey(key.plaintext))
    memKeys.set(id, { id, key: key.plaintext, namespace, role: key.role, collections: collections.join(',') })
    return
  }
  await engineFetch('/keys', {
    method: 'POST',
    apiKey: getPoolRuntime().adminKey,
    namespace,
    body: JSON.stringify({
      value: key.plaintext,
      description: key.description,
      actions: ROLE_ACTIONS[key.role],
      collections,
      expires_at: key.expiresAt ? Math.floor(key.expiresAt.getTime() / 1000) : 0,
    }),
  })
}

/** Make the engine refuse a key. One it does not have is already refused. */
export async function dropEngineKey(id: string): Promise<void> {
  if (!isLivePool()) {
    memKeys.delete(id)
    return
  }
  try {
    await engineFetch(`/v1/keys/${enginePathPart(id, 'key id')}`, { method: 'DELETE', apiKey: getPoolRuntime().adminKey })
  }
  catch (error) {
    if (!(error instanceof HttpError && error.status === 404))
      throw error
  }
}

/** Every key the engine accepts, in every namespace. */
export async function listEngineKeys(): Promise<EngineKey[]> {
  if (!isLivePool())
    return [...memKeys.values()].map(({ id, namespace }) => ({ id, namespace }))
  const { keys } = await engineFetch('/v1/keys', { method: 'GET', apiKey: getPoolRuntime().adminKey })
  return (Array.isArray(keys) ? keys : []).map((key: Record<string, unknown>) => ({ id: String(key.id), namespace: String(key.namespace) }))
}
