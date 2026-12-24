import { parseSqlDateTime, sqlDateTime } from '@stacksjs/database'
import { log } from '@stacksjs/logging'
import { job } from '@stacksjs/queue'
import { run } from '../Billing/sql'
import { isReplaced, projectOwner } from './apiKeys'

/** How many days before a key expires its team is told, the last call first. */
export const EXPIRY_NOTICE_DAYS = [3, 14] as const

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * Queue an email for every project with keys that are about to expire: search
 * stops the moment one does. Each key is announced once at every step. The
 * claim is one INSERT, given back when the email cannot be queued. A key made
 * to live no longer than a step is not announced at it, and a rotated one not
 * at all: its end was chosen when it was rotated.
 */
export async function announceExpiringKeys(now: Date = new Date()): Promise<{ queued: number, failed: number }> {
  run('DELETE FROM key_expiry_notices WHERE key_expires_at < ?', [now.toISOString()])
  const horizon = new Date(now.getTime() + Math.max(...EXPIRY_NOTICE_DAYS) * DAY_MS)
  const rows = run(
    `SELECT k.id, k.owner_id, k.scopes, k.expires_at, k.created_at FROM api_keys k JOIN projects p ON CAST(p.id AS TEXT) = CAST(k.owner_id AS TEXT)
     WHERE k.owner_type = ? AND k.revoked_at IS NULL AND p.archived_at IS NULL AND k.expires_at > ? AND k.expires_at <= ? ORDER BY k.id`,
    [projectOwner(0).type, sqlDateTime(now), sqlDateTime(horizon)],
  )
  const claimed = new Map<number, { keyIds: number[], claims: number[] }>()
  for (const row of rows) {
    const expires = parseSqlDateTime(row.expires_at)
    const created = parseSqlDateTime(row.created_at)
    const scopes = (typeof row.scopes === 'string' ? JSON.parse(row.scopes) : row.scopes ?? []) as string[]
    if (!expires || isReplaced({ scopes }))
      continue
    const days = EXPIRY_NOTICE_DAYS.find(step => expires.getTime() - now.getTime() <= step * DAY_MS)
    if (!days || (created && expires.getTime() - created.getTime() <= days * DAY_MS))
      continue
    const [claim] = run(
      'INSERT INTO key_expiry_notices (key_id, key_expires_at, days) VALUES (?, ?, ?) ON CONFLICT (key_id, key_expires_at, days) DO NOTHING RETURNING id',
      [Number(row.id), expires.toISOString(), days],
    )
    if (!claim)
      continue
    const project = claimed.get(Number(row.owner_id)) ?? { keyIds: [], claims: [] }
    project.keyIds.push(Number(row.id))
    project.claims.push(Number(claim.id))
    claimed.set(Number(row.owner_id), project)
  }
  let failed = 0
  for (const [projectId, { keyIds, claims }] of claimed) {
    try {
      await job('SendKeyExpiryNotice', { projectId, keyIds }).dispatch()
    }
    catch (error) {
      failed++
      for (const id of claims)
        run('DELETE FROM key_expiry_notices WHERE id = ?', [id])
      log.error(`[keys] could not queue the expiry notice of project ${projectId}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  return { queued: claimed.size - failed, failed }
}
