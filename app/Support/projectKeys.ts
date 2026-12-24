import type { ProjectRef } from './rows'
import type { ApiKeyRecord, CreatedApiKey } from '@stacksjs/auth'
import type { KeyRules } from './apiKeys'
import { createApiKey, revokeApiKey, updateApiKey } from '@stacksjs/auth'
import { config } from '@stacksjs/config'
import { db, sqlDateTime } from '@stacksjs/database'
import { HttpError } from '@stacksjs/error-handling'
import { log } from '@stacksjs/logging'
import { run } from '../Billing/sql'
import PoolNamespace from '../Models/PoolNamespace'
import { engineRole, kindFor, originsFor, projectOwner, requireRoomForKey, scopesFor } from './apiKeys'
import { dropEngineKey, engineKeyId, listEngineKeys, projectEngineKey, registerEngineKey } from './zigSearchPool'

/**
 * The life of a project's API key, in the two places that know it: this
 * app's `api_keys`, which is the truth, and the search engine, which is what
 * a customer's request reaches.
 */

/**
 * The engine checks a key's actions, collections and expiry but not where a
 * request comes from. A limit nothing enforces is worse than none, so it is
 * refused until the engine can (`pool.enforcesKeyLimits`).
 */
export function refuseUnenforcedLimits(rules: Pick<KeyRules, 'allowedOrigins' | 'allowedIps'>): void {
  if (!config.searchhq.pool.enforcesKeyLimits && (rules.allowedOrigins.length || rules.allowedIps.length))
    throw new HttpError(422, 'Limiting a key to origins or IP addresses is not available yet. Limit it to collections, or give it an expiry.')
}

export interface NewKey { name: string, rules: KeyRules, expiresAt?: Date | null }

/**
 * Create a key and register it with the engine. `rules` have been through
 * `checkKeyRules`. If the engine does not take the key it is revoked and the
 * call fails, so nobody is handed a key that does not work.
 */
export async function issueProjectKey(project: ProjectRef, { name, rules, expiresAt = null }: NewKey): Promise<CreatedApiKey> {
  refuseUnenforcedLimits(rules)
  // First, so that an engine that is missing or down fails before a key exists.
  const { namespace } = await projectEngineKey(project)
  const created = await createApiKey({
    owner: projectOwner(Number(project.id)),
    name,
    kind: kindFor(rules.type),
    scopes: scopesFor(rules),
    allowedOrigins: originsFor(rules),
    allowedIps: rules.allowedIps,
    expiresAt,
  })
  const role = engineRole(rules.actions)
  try {
    // Checked again: two requests at once both saw room for one more.
    await requireRoomForKey(Number(project.id), Number(created.key.id))
    if (role) {
      await registerEngineKey(namespace, {
        plaintext: created.plaintext,
        role,
        collections: rules.collections,
        expiresAt: created.key.expiresAt,
        description: `searchhq key ${created.key.uuid}`,
      })
    }
  }
  catch (error) {
    await revokeApiKey(created.key.id)
    throw error
  }
  return created
}

async function engineIdOf(key: Pick<ApiKeyRecord, 'id'>): Promise<string> {
  const row = await db.selectFrom('api_keys').where('id', '=', key.id).select(['key_hash']).executeTakeFirst() as { key_hash?: unknown } | undefined
  return engineKeyId(String(row?.key_hash ?? ''))
}

/**
 * Stop a key, here and on the engine. Safe to repeat: when the engine does
 * not answer this throws with the key already revoked here, and calling it
 * again, or the ReconcileEngineKeys job, finishes the engine's half.
 */
export async function revokeProjectKey(key: Pick<ApiKeyRecord, 'id'>): Promise<void> {
  await revokeApiKey(key.id)
  await dropEngineKey(await engineIdOf(key))
}

/**
 * Let a replaced key work for `overlapSeconds` more, never longer than it
 * would have. The engine cannot change a key's expiry without the key, which
 * nobody has kept, so ReconcileEngineKeys drops it there when the time comes.
 * Returns when the key stops.
 */
export async function retireProjectKey(key: ApiKeyRecord, overlapSeconds: number): Promise<Date> {
  if (overlapSeconds <= 0) {
    await revokeApiKey(key.id)
    try {
      await dropEngineKey(await engineIdOf(key))
    }
    catch (error) {
      // The replacement exists and is shown once: failing now would lose it.
      log.error(`[keys] the engine still accepts replaced key ${key.uuid}; ReconcileEngineKeys will retry`, error)
    }
    return new Date()
  }
  const until = new Date(Date.now() + overlapSeconds * 1000)
  const stops = key.expiresAt && key.expiresAt < until ? key.expiresAt : until
  await updateApiKey(key.id, { expiresAt: stops })
  return stops
}

/** The key ids each of our namespaces should have on the engine. */
async function wantedEngineKeys(): Promise<Map<string, Set<string>>> {
  const wanted = new Map<string, Set<string>>()
  const byProject = new Map<string, Set<string>>()
  for (const row of await PoolNamespace.all()) {
    const ids = new Set([String(row.engineKeyId ?? '')])
    wanted.set(String(row.namespace), ids)
    byProject.set(String(row.project_id), ids)
  }
  const keys = run(
    'SELECT owner_id, key_hash FROM api_keys WHERE owner_type = ? AND revoked_at IS NULL AND suspended_at IS NULL AND (expires_at IS NULL OR expires_at > ?)',
    [projectOwner(0).type, sqlDateTime()],
  )
  for (const key of keys)
    byProject.get(String(key.owner_id))?.add(engineKeyId(String(key.key_hash)))
  return wanted
}

/** Longer than minting a namespace's own key takes to reach the database. */
const SETTLE_MS = 2000

/**
 * Drop every key the engine accepts in a project's namespace that this app
 * does not list as active: revoked while the engine was down, past the end of
 * a rotation's overlap, suspended, or made on the engine with an admin key,
 * where no dashboard would show it. Namespaces that are not ours are left
 * alone.
 */
export async function reconcileEngineKeys(settleMs = SETTLE_MS): Promise<{ dropped: number, failed: number }> {
  const stray = (keys: Awaited<ReturnType<typeof listEngineKeys>>, wanted: Map<string, Set<string>>) =>
    keys.filter(({ id, namespace }) => wanted.has(namespace) && !wanted.get(namespace)!.has(id))

  const result = { dropped: 0, failed: 0 }
  let strays = stray(await listEngineKeys(), await wantedEngineKeys())
  if (!strays.length)
    return result
  // A key can be on the engine moments before the database says whose it is.
  await Bun.sleep(settleMs)
  strays = stray(strays, await wantedEngineKeys())
  for (const { id, namespace } of strays) {
    try {
      await dropEngineKey(id)
      result.dropped++
    }
    catch (error) {
      result.failed++
      log.error(`[keys] could not drop key ${id} of ${namespace}`, error)
    }
  }
  return result
}
