import type { ProjectRef } from './rows'
import type { ApiKeyRecord, CreatedApiKey } from '@stacksjs/auth'
import type { KeyRules } from './apiKeys'
import { createApiKey, revokeApiKey, updateApiKey } from '@stacksjs/auth'
import { config } from '@stacksjs/config'
import { db, sqlDateTime } from '@stacksjs/database'
import { HttpError } from '@stacksjs/error-handling'
import { log } from '@stacksjs/logging'
import { run } from '../Billing/sql'
import { engineActions, kindFor, originsFor, projectOwner, REPLACED_SCOPE, requireRoomForKey, scopesFor } from './apiKeys'
import { sendOpsAlert } from './opsAlerts'
import { dropEngineKey, engineKeyId, forgetEngineNamespace, listEngineKeys, projectEngineKey, registerEngineKey } from './zigSearchPool'

/**
 * The life of a project's API key, in the two places that know it: this
 * app's `api_keys`, which is the truth, and the search engine, which is what
 * a customer's request reaches.
 */

/**
 * A limit nothing enforces is worse than none, so one is refused until the
 * engine can hold a request to it (`pool.enforcesKeyLimits`).
 */
function refuseUnenforcedLimits(rules: Pick<KeyRules, 'allowedOrigins' | 'allowedIps'>): void {
  const { origins, ips } = config.searchhq.pool.enforcesKeyLimits
  if ((!origins && rules.allowedOrigins.length) || (!ips && rules.allowedIps.length))
    throw new HttpError(422, `Limiting a key to ${origins ? 'IP addresses' : 'origins or IP addresses'} is not available yet. Limit it to collections, or give it an expiry.`)
}

export interface NewKey { name: string, rules: KeyRules, expiresAt?: Date | null }

/**
 * Create a key and register it with the engine. `rules` have been through
 * `checkKeyRules`. If the engine does not take the key it is revoked and the
 * call fails, so nobody is handed a key that does not work.
 */
export async function issueProjectKey(project: ProjectRef, key: NewKey): Promise<CreatedApiKey> {
  const { name, rules } = key
  const expiresAt = key.expiresAt ?? null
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
  const actions = engineActions(rules.actions)
  try {
    // Checked again: two requests at once both saw room for one more.
    await requireRoomForKey(Number(project.id), Number(created.key.id))
    if (actions.length) {
      await registerEngineKey(namespace, {
        plaintext: created.plaintext,
        actions,
        collections: rules.collections,
        allowedOrigins: rules.allowedOrigins,
        allowedIps: rules.allowedIps,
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
  await updateApiKey(key.id, { expiresAt: stops, scopes: [...key.scopes, REPLACED_SCOPE] })
  return stops
}

interface WantedKeys {
  /** The namespace's own key, which the dashboard uses. Empty while it has none. */
  own: string
  /** Customers' keys. */
  customers: Set<string>
}

/** The keys each of our namespaces should have on the engine. An archived project should have none. */
function wantedEngineKeys(): Map<string, WantedKeys> {
  const wanted = new Map<string, WantedKeys>()
  const byProject = new Map<string, WantedKeys>()
  for (const row of run('SELECT n.project_id, n.namespace, n.engine_key_id, p.archived_at FROM pool_namespaces n JOIN projects p ON p.id = n.project_id')) {
    const keys: WantedKeys = { own: row.archived_at ? '' : String(row.engine_key_id ?? ''), customers: new Set() }
    wanted.set(String(row.namespace), keys)
    if (!row.archived_at)
      byProject.set(String(row.project_id), keys)
  }
  const keys = run(
    'SELECT owner_id, key_hash, scopes FROM api_keys WHERE owner_type = ? AND revoked_at IS NULL AND suspended_at IS NULL AND (expires_at IS NULL OR expires_at > ?)',
    [projectOwner(0).type, sqlDateTime()],
  )
  for (const key of keys) {
    const scopes = (typeof key.scopes === 'string' ? JSON.parse(key.scopes) : key.scopes ?? []) as string[]
    // A key for SearchHQ's own API only was never sent to the engine.
    if (engineActions(scopes).length)
      byProject.get(String(key.owner_id))?.customers.add(engineKeyId(String(key.key_hash)))
  }
  return wanted
}

/** Longer than minting a namespace's own key takes to reach the database. */
const SETTLE_MS = 2000

/** A lost key ops has heard of, so that one loss is one alert, also after a deploy. */
const lostKey = (id: string) => `lost-key:${id}`

async function reportLostKeys(lost: string[], namespaces: Set<string>): Promise<void> {
  const known = await Promise.all(lost.map(id => cache.get(lostKey(id))))
  const fresh = lost.filter((_, at) => !known[at])
  if (!fresh.length)
    return
  const alert = await sendOpsAlert({
    severity: 'critical',
    category: 'pool',
    subject: `The search engine lost ${fresh.length} API ${fresh.length === 1 ? 'key' : 'keys'}`,
    message: 'These keys are active in the dashboard and the engine refuses them. Only a hash of each is stored here, so they cannot be put back: restore the engine\'s data from a backup, or ask these teams to rotate their keys.',
    details: { keys: fresh.length, namespaces: [...namespaces].slice(0, 20) },
  })
  if (alert.delivered)
    await Promise.all(fresh.map(id => cache.set(lostKey(id), 1, 90 * 86_400)))
}

/**
 * Drop every key the engine accepts in a project's namespace that this app
 * does not list as active: revoked while the engine was down, past the end of
 * a rotation's overlap, suspended, or made on the engine with an admin key,
 * where no dashboard would show it. Namespaces that are not ours are left
 * alone. The other way round, a namespace whose own key the engine has lost
 * gets a new one, and ops hears of lost customer keys, which nobody can remake.
 */
export async function reconcileEngineKeys(settleMs = SETTLE_MS): Promise<{ dropped: number, lost: number, failed: number }> {
  const compare = (onEngine: Awaited<ReturnType<typeof listEngineKeys>>, wanted: Map<string, WantedKeys>) => {
    const has = new Set(onEngine.map(key => key.id))
    return {
      strays: onEngine.filter(({ id, namespace }) => wanted.has(namespace) && wanted.get(namespace)!.own !== id && !wanted.get(namespace)!.customers.has(id)),
      keyless: [...wanted].filter(([, keys]) => keys.own && !has.has(keys.own)).map(([namespace]) => namespace),
      lost: [...wanted].flatMap(([namespace, keys]) => [...keys.customers].filter(id => !has.has(id)).map(id => ({ id, namespace }))),
    }
  }

  const result = { dropped: 0, lost: 0, failed: 0 }
  const first = compare(await listEngineKeys(), wantedEngineKeys())
  if (!first.strays.length && !first.keyless.length && !first.lost.length)
    return result
  // One side can know a key moments before the other: only what still differs counts.
  await Bun.sleep(settleMs)
  const { strays, keyless, lost } = compare(await listEngineKeys(), wantedEngineKeys())
  const before = new Set([...first.strays, ...first.lost].map(key => key.id))

  for (const { id, namespace } of strays.filter(key => before.has(key.id))) {
    try {
      await dropEngineKey(id)
      result.dropped++
    }
    catch (error) {
      result.failed++
      log.error(`[keys] could not drop key ${id} of ${namespace}`, error)
    }
  }
  for (const namespace of keyless.filter(name => first.keyless.includes(name)))
    forgetEngineNamespace(namespace)
  const missing = lost.filter(key => before.has(key.id))
  result.lost = missing.length
  await reportLostKeys(missing.map(key => key.id), new Set(missing.map(key => key.namespace)))
  return result
}
