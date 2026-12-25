import type { NamespaceRow, ProjectRef } from '../rows'
import type { NamespaceUsage, PoolQuota, PoolTierId } from './types'
import { HttpError } from '@stacksjs/error-handling'
import { log } from '@stacksjs/logging'
import { run } from '../../Billing/sql'
import PoolNamespace from '../../Models/PoolNamespace'
import Project from '../../Models/Project'
import TeamBilling from '../../Models/TeamBilling'
import { planSpec } from '../plans'
import { ensureMemNamespace, getMemNamespace, memDescribeNamespace, memKeys, memNamespaces } from './memory'
import { engineCount, engineFetch, engineResponse, getPoolRuntime, isLivePool, poolMode } from './runtime'

/**
 * A project's namespace on the engine. Built from ids, never from the slug: a
 * slug follows the project's name, so another project can take it later and
 * would then be given the first one's data. Rows made before this keep the
 * name they have.
 */
export function namespaceNameFor(teamId: number, projectId: number): string {
  return `t${teamId}-p${projectId}`
}

export function resolveTierQuota(tier: string): PoolQuota {
  const spec = planSpec(tier)
  return {
    tier: spec.id,
    maxCollections: spec.maxCollections,
    maxDocuments: spec.maxDocuments,
    searchesPerSecond: spec.searchesPerSecond,
  }
}

export async function resolveTeamPlanTier(teamId: number): Promise<PoolTierId> {
  const billing = await TeamBilling.where('team_id', teamId).first()
  return planSpec(String(billing?.planTier ?? 'free')).id
}

/** What provisioning reads of a project. */
export type PoolProject = ProjectRef

function findNamespace(projectId: number) {
  return PoolNamespace.where('project_id', projectId).first()
}

/** The project's row, created `pending` when it has none. Two requests at once get the same one. */
async function claimNamespace(project: PoolProject, quota: PoolQuota): Promise<NamespaceRow> {
  const projectId = Number(project.id)
  const teamId = Number(project.team_id ?? project.teamId)
  const existing = await findNamespace(projectId)
  if (existing)
    return existing as NamespaceRow
  try {
    return await PoolNamespace.create({
      project_id: projectId,
      team_id: teamId,
      namespace: namespaceNameFor(teamId, projectId),
      planTier: quota.tier,
      maxCollections: quota.maxCollections,
      maxDocuments: quota.maxDocuments,
      searchesPerSecond: quota.searchesPerSecond,
      status: 'pending',
    }) as NamespaceRow
  }
  catch (error) {
    const winner = await findNamespace(projectId)
    if (winner)
      return winner as NamespaceRow
    throw error
  }
}

/**
 * The namespace's own admin key, when the row holds one the live engine knows.
 * A row from before the pool went live holds an in-memory key, which it does
 * not.
 */
function liveEngineKey(row: NamespaceRow): string {
  const id = String(row.engineKeyId ?? '')
  const key = String(row.engineAdminKey ?? '')
  return id && key && !id.startsWith('mem_') && !key.startsWith('zs_mem_') ? key : ''
}

/**
 * Write the secret through the model's static `update`, the only update that
 * encrypts: `row.update()`, `row.save()` and a query's `update()` store an
 * `encrypted` column as plain text.
 */
async function storeEngineKey(row: NamespaceRow, changes: { engineKeyId?: string, engineAdminKey: string }): Promise<void> {
  await PoolNamespace.update(Number(row.id), changes)
}

const KEY_WRITE_WAIT_MS = 50
const KEY_WRITE_ATTEMPTS = 40

/**
 * Give the row an engine admin key unless it has one. The id is claimed with a
 * conditional update, so when two requests mint at once one wins and the other
 * deletes the key it made. The secret follows in a second write, encrypted, so a row can briefly have an id and no secret: wait for it.
 */
async function ensureEngineKey(row: NamespaceRow, quota: PoolQuota): Promise<void> {
  let current = row
  for (let attempt = 0; attempt < KEY_WRITE_ATTEMPTS; attempt++) {
    if (liveEngineKey(current))
      return
    const id = String(current.engineKeyId ?? '')
    if (!id || id.startsWith('mem_'))
      break
    await Bun.sleep(KEY_WRITE_WAIT_MS)
    current = (await PoolNamespace.find(row.id))! as NamespaceRow
  }

  const { adminKey } = getPoolRuntime()
  const namespace = String(row.namespace)
  const minted = await engineFetch('/v1/keys', {
    method: 'POST',
    apiKey: adminKey,
    body: JSON.stringify({
      namespace,
      role: 'admin',
      collections: '*',
      searches_per_second: quota.searchesPerSecond,
      description: `searchhq control-plane admin key for ${namespace}`,
    }),
  })
  const mintedId = String(minted.id ?? '')
  if (!mintedId)
    throw new HttpError(502, 'The search engine did not make a key. Try again shortly.')
  const claimed = run(
    'UPDATE pool_namespaces SET engine_key_id = ? WHERE id = ? AND COALESCE(engine_key_id, \'\') = ? RETURNING id',
    [mintedId, row.id, String(current.engineKeyId ?? '')],
  )
  if (!claimed.length) {
    await engineFetch(`/v1/keys/${encodeURIComponent(mintedId)}`, { method: 'DELETE', apiKey: adminKey })
    return ensureEngineKey((await PoolNamespace.find(row.id))! as NamespaceRow, quota)
  }
  await storeEngineKey(row, { engineAdminKey: String(minted.key ?? '') })
}

async function dropEngineKey(id: string): Promise<void> {
  try {
    await engineFetch(`/v1/keys/${encodeURIComponent(id)}`, { method: 'DELETE', apiKey: getPoolRuntime().adminKey })
  }
  catch (error) {
    // Already gone is what we wanted.
    if (!(error instanceof HttpError && error.status === 404))
      throw error
  }
}

/**
 * Create the project's namespace on the engine, or bring its quotas in line
 * with the team's plan. Safe to repeat. Throws when the engine cannot be
 * reached; the row then stays `pending` and the next use, or the scheduled
 * ProvisionPendingNamespaces job, finishes it.
 */
export async function provisionProjectNamespace(project: PoolProject, tierOverride?: PoolTierId): Promise<NamespaceRow> {
  const quota = resolveTierQuota(tierOverride ?? await resolveTeamPlanTier(Number(project.team_id ?? project.teamId)))
  const row = await claimNamespace(project, quota)
  const nsName = String(row.namespace)

  if (isLivePool()) {
    const { adminKey } = getPoolRuntime()
    await engineFetch(`/v1/namespaces/${encodeURIComponent(nsName)}`, {
      method: 'PUT',
      apiKey: adminKey,
      body: JSON.stringify({
        max_collections: quota.maxCollections,
        max_documents: quota.maxDocuments,
        searches_per_second: quota.searchesPerSecond,
      }),
    })
    // The key has a rate of its own, from the plan it was made under.
    const outgrown = quota.searchesPerSecond === 0 && Number(row.searchesPerSecond) > 0 ? liveEngineKey(row) && String(row.engineKeyId) : ''
    if (outgrown)
      run('UPDATE pool_namespaces SET engine_key_id = ?, engine_admin_key = ? WHERE id = ? AND engine_key_id = ?', ['', '', row.id, outgrown])
    await ensureEngineKey(outgrown ? (await PoolNamespace.find(row.id))! as NamespaceRow : row, quota)
    if (outgrown)
      await dropEngineKey(outgrown)
  }
  else {
    const ns = ensureMemNamespace(nsName, quota)
    ns.max_collections = quota.maxCollections
    ns.max_documents = quota.maxDocuments
    ns.searches_per_second = quota.searchesPerSecond
    if (!row.engineAdminKey) {
      const id = `mem_${nsName}`
      const key = `zs_mem_${nsName}`
      memKeys.set(id, { id, key, namespace: nsName, actions: ['*'], collections: '*' })
      await storeEngineKey(row, { engineKeyId: id, engineAdminKey: key })
    }
  }

  const finished = run(
    `UPDATE pool_namespaces SET plan_tier = ?, max_collections = ?, max_documents = ?, searches_per_second = ?, status = 'provisioned', last_synced_at = ?
     WHERE id = ? AND status <> 'suspended' RETURNING id`,
    [quota.tier, quota.maxCollections, quota.maxDocuments, quota.searchesPerSecond, new Date().toISOString(), row.id],
  )
  // Archived while this ran: the key it made here must not outlive that.
  if (!finished.length)
    await suspendProjectNamespace(project)
  return (await PoolNamespace.find(row.id))! as NamespaceRow
}

/**
 * Provision for a project that was just created or restored. The project is
 * already saved, so an engine that is down or not set up yet must not turn
 * that into an error: the namespace stays `pending` and is finished later.
 */
export async function requestProjectNamespace(project: PoolProject): Promise<NamespaceRow> {
  const quota = resolveTierQuota(await resolveTeamPlanTier(Number(project.team_id ?? project.teamId)))
  const row = await claimNamespace(project, quota)
  if (row.status === 'suspended')
    await row.update({ status: 'pending' })
  if (poolMode() === 'unavailable')
    return row
  try {
    return await provisionProjectNamespace(project)
  }
  catch (error) {
    log.warn(`[pool] namespace ${String(row.namespace)} stays pending: ${error instanceof Error ? error.message : String(error)}`)
    return (await PoolNamespace.find(row.id))! as NamespaceRow
  }
}

/**
 * Bring the engine in line with what the database says: finish every namespace
 * still waiting for it, give each its plan's quotas (the team may have changed
 * plans, or the plan its limits), and shut the ones of archived projects that
 * it could not be told about at the time.
 */
export async function provisionPendingNamespaces(): Promise<{ provisioned: number, suspended: number, failed: number }> {
  const result = { provisioned: 0, suspended: 0, failed: 0 }
  if (poolMode() === 'unavailable')
    return result
  const rows = run(`SELECT n.project_id, n.namespace, n.status, n.plan_tier, n.max_collections, n.max_documents, n.searches_per_second, p.archived_at, b.plan_tier AS team_tier
    FROM pool_namespaces n JOIN projects p ON p.id = n.project_id LEFT JOIN team_billings b ON b.team_id = n.team_id
    WHERE n.status <> 'suspended'`)
  for (const row of rows) {
    const quota = resolveTierQuota(String(row.team_tier ?? 'free'))
    const settled = row.status === 'provisioned' && row.plan_tier === quota.tier && Number(row.max_collections) === quota.maxCollections
      && Number(row.max_documents) === quota.maxDocuments && Number(row.searches_per_second) === quota.searchesPerSecond
    if (settled && !row.archived_at)
      continue
    try {
      const project = (await Project.find(Number(row.project_id)))!
      if (project.archivedAt) {
        await suspendProjectNamespace(project)
        result.suspended++
      }
      else {
        await provisionProjectNamespace(project)
        result.provisioned++
      }
    }
    catch (error) {
      result.failed++
      log.error(`[pool] could not bring ${String(row.namespace)} up to date`, error)
      // An engine that is down fails for every one of them, slowly.
      if (error instanceof HttpError && error.status === 502)
        break
    }
  }
  return result
}

/**
 * The engine no longer has this namespace, or its key: it lost data, or was
 * replaced by another. The next use, or ProvisionPendingNamespaces, makes them
 * again.
 */
export function forgetEngineNamespace(namespace: string): void {
  run('UPDATE pool_namespaces SET status = ?, engine_key_id = ?, engine_admin_key = ? WHERE namespace = ? AND status = ?', ['pending', '', '', namespace, 'provisioned'])
}

/** The project's namespace, provisioned now if it was still waiting. */
export async function ensureProjectNamespace(project: PoolProject): Promise<NamespaceRow> {
  const existing = await findNamespace(Number(project.id)) as NamespaceRow | null
  if (!existing || existing.status === 'pending')
    return await provisionProjectNamespace(project)
  if (existing.status === 'suspended')
    return existing
  if (isLivePool())
    return liveEngineKey(existing) ? existing : await provisionProjectNamespace(project)
  ensureMemNamespace(String(existing.namespace), {
    tier: 'free',
    maxCollections: Number(existing.maxCollections),
    maxDocuments: Number(existing.maxDocuments),
    searchesPerSecond: Number(existing.searchesPerSecond),
  })
  return existing
}

/**
 * Lock an archived project out of its namespace by revoking the namespace's
 * engine admin key, the only key the control plane uses for it. Its quotas are
 * left alone: on the engine a limit of 0 means unlimited, not none. An engine
 * failure throws, so the row never says "suspended" while the key still works.
 */
export async function suspendProjectNamespace(project: PoolProject) {
  const existing = await PoolNamespace.where('project_id', Number(project.id)).first()
  if (!existing)
    return null
  const keyId = String(existing.engineKeyId ?? '')
  if (keyId) {
    if (isLivePool()) {
      await dropEngineKey(keyId)
    }
    else {
      memKeys.delete(keyId)
    }
  }
  await existing.update({ status: 'suspended', engineKeyId: '', engineAdminKey: '', lastSyncedAt: new Date().toISOString() })
  return existing
}

/** Erase a namespace on the engine, with its documents and every key to it. One it does not have is fine. */
export async function dropNamespace(name: string): Promise<void> {
  if (!isLivePool()) {
    memNamespaces.delete(name)
    for (const [id, key] of memKeys) {
      if (key.namespace === name)
        memKeys.delete(id)
    }
    return
  }
  try {
    await engineFetch(`/v1/namespaces/${encodeURIComponent(name)}`, { method: 'DELETE', apiKey: getPoolRuntime().adminKey })
  }
  catch (error) {
    if (!(error instanceof HttpError && error.status === 404))
      throw error
  }
}

export interface NamespaceCounters {
  /** Searches since the engine started. */
  searches: number
  /** Documents it holds now. */
  documents: number
}

/**
 * The counters of every namespace on the engine, in one request: asking for
 * each in turn would keep the queue waiting for as long as an engine that
 * hangs has customers. A namespace missing here is missing on the engine.
 */
export async function namespaceCounters(): Promise<Map<string, NamespaceCounters>> {
  if (!isLivePool())
    return new Map([...memNamespaces.values()].map(ns => [ns.name, { searches: ns.searches, documents: memDescribeNamespace(ns).documents }]))
  const { namespaces } = await engineFetch('/v1/namespaces', { method: 'GET', apiKey: getPoolRuntime().adminKey })
  if (!Array.isArray(namespaces))
    throw new HttpError(502, 'The search engine sent an answer that could not be read.')
  return new Map((namespaces as Array<{ name: unknown, documents: unknown, usage?: { searches?: unknown } }>).map(ns => [
    String(ns.name),
    { searches: engineCount(ns.usage?.searches), documents: engineCount(ns.documents) },
  ]))
}

/** When the engine started, at the latest a second early; null when it does not say. */
export async function engineStartedAt(): Promise<Date | null> {
  if (!isLivePool())
    return null
  try {
    const metrics = await (await engineResponse('/metrics', { method: 'GET', apiKey: getPoolRuntime().adminKey })).text()
    const uptime = /^zig_search_uptime_seconds (\d+)/m.exec(metrics)?.[1]
    return uptime === undefined ? null : new Date(Date.now() - (Number(uptime) + 1) * 1000)
  }
  catch (error) {
    log.warn(`[pool] the engine does not say when it started: ${error instanceof Error ? error.message : String(error)}`)
    return null
  }
}

export async function getNamespaceUsage(project: PoolProject): Promise<NamespaceUsage> {
  const record = await ensureProjectNamespace(project)
  const nsName = String(record.namespace)
  if (isLivePool()) {
    const { adminKey } = getPoolRuntime()
    const described = await engineFetch(`/v1/namespaces/${encodeURIComponent(nsName)}`, { method: 'GET', apiKey: adminKey })
    return described as unknown as NamespaceUsage
  }
  return memDescribeNamespace(getMemNamespace(nsName))
}

export async function projectEngineKey(project: PoolProject): Promise<{ namespace: string, key: string }> {
  const record = await ensureProjectNamespace(project)
  // An archived project's key was revoked; only RestoreProjectAction re-issues one.
  if (record.status === 'suspended')
    throw new HttpError(409, 'This project is archived. Restore it to use its search data.')
  return { namespace: String(record.namespace), key: String(record.engineAdminKey ?? '') }
}
