import { listApiKeys, revokeApiKey } from '@stacksjs/auth'
import { createPersonalTeam } from '@stacksjs/auth/personal-team'
import { db, sqlDateTime } from '@stacksjs/database'
import { deleteTeamReferences } from '@stacksjs/defaults/app/Actions/Teams/delete-team-references.ts'
import { HttpError } from '@stacksjs/error-handling'
import { log } from '@stacksjs/logging'
import { recordFinalInvoice } from '../Billing/billing'
import { run } from '../Billing/sql'
import { projectOwner } from './apiKeys'
import { eraseManagementKeys } from './managementKeys'
import { watch } from './watch'
import { dropNamespace, poolMode, resolveTeamPlanTier } from './zigSearchPool'

/**
 * Deleting for good. What SearchHQ keeps goes in one transaction, which also
 * notes the namespaces the engine has to erase; `purgeNamespaces` does that
 * part and is repeated until the engine has.
 */

/** Everything kept for a project, and the project. Call it in a transaction. */
export async function eraseProject(projectId: number): Promise<void> {
  // Revoked first: a revoked key stops at once, where a missing one may be cached.
  for (const key of await listApiKeys(projectOwner(projectId))) {
    if (!key.revokedAt)
      await revokeApiKey(key.id)
  }
  run('INSERT INTO namespace_purges (namespace) SELECT namespace FROM pool_namespaces WHERE project_id = ? ON CONFLICT (namespace) DO UPDATE SET purged_at = NULL, attempts = 0', [projectId])
  for (const table of ['search_query_logs', 'widget_searches', 'project_search_days', 'pool_namespaces'])
    run(`DELETE FROM ${table} WHERE project_id = ?`, [projectId])
  run('DELETE FROM api_keys WHERE owner_type = ? AND owner_id = ?', [projectOwner(projectId).type, String(projectId)])
  run('UPDATE teams SET default_project_id = NULL WHERE default_project_id = ?', [projectId])
  run('DELETE FROM projects WHERE id = ?', [projectId])
}

/** Refuses while something of the team's still runs or is still to be paid. */
async function requireSettledTeam(teamId: number, team: string): Promise<void> {
  if (run('SELECT id FROM clusters WHERE team_id = ? AND deleted_at IS NULL LIMIT 1', [teamId]).length)
    throw new HttpError(409, `${team} still has a dedicated cluster. Delete it first, so that nothing keeps running in your cloud account.`)
  // Stripe would go on charging for a subscription nobody can cancel here any more.
  if (await resolveTeamPlanTier(teamId) !== 'free' || run('SELECT id FROM team_billings WHERE team_id = ? AND stripe_subscription_id IS NOT NULL', [teamId]).length)
    throw new HttpError(409, `${team} is on a paid plan. Change it to Free under Billing, and delete it once the paid month has ended.`)
}

/** Everything SearchHQ keeps for a team, but not the team or its members. Call it in a transaction. */
async function eraseTeamData(teamId: number): Promise<void> {
  await recordFinalInvoice(teamId)
  for (const { id } of run('SELECT id FROM projects WHERE team_id = ?', [teamId]))
    await eraseProject(Number(id))
  for (const table of ['search_query_logs', 'widget_searches', 'project_search_days', 'cluster_usage_segments', 'clusters', 'team_billings'])
    run(`DELETE FROM ${table} WHERE team_id = ?`, [teamId])
  // An invoice that asked for money is a record we must keep, without whose it was.
  run('DELETE FROM billing_periods WHERE team_id = ? AND total_cents = 0', [teamId])
  run('UPDATE billing_periods SET team_id = NULL, billed_to = NULL WHERE team_id = ?', [teamId])
  await eraseManagementKeys(teamId)
  run('DELETE FROM outbound_webhook_deliveries WHERE endpoint_id IN (SELECT id FROM outbound_webhook_endpoints WHERE owner_type = ? AND owner_id = ?)', ['Team', String(teamId)])
  run('DELETE FROM outbound_webhook_endpoints WHERE owner_type = ? AND owner_id = ?', ['Team', String(teamId)])
  // Who agreed to the terms, and when, is ours to be able to show.
  run('DELETE FROM activities WHERE team_id = ? AND type <> ?', [teamId, 'account.terms_accepted'])
}

/**
 * Everyone needs a team: the dashboard shows nothing without one, and has no
 * way to make one. Whoever is in no team but `leavingTeamId` gets their own,
 * as signing up gives them.
 */
export async function giveTeamToStranded(userIds: number[], leavingTeamId?: number): Promise<void> {
  for (const userId of userIds) {
    if (run('SELECT id FROM team_members WHERE user_id = ? AND status = ? AND team_id <> ? LIMIT 1', [userId, 'active', leavingTeamId ?? 0]).length)
      continue
    const [user] = run('SELECT name, email FROM users WHERE id = ? AND disabled_at IS NULL', [userId])
    if (user)
      await createPersonalTeam(db as never, userId, user.name as string | null, String(user.email))
  }
}

/**
 * `config.auth.teams.beforeDelete`: the framework then deletes the members,
 * the invitations and the team itself. The engine is told by the
 * PurgeNamespaces job: asking it here would leave the team half deleted for as
 * long as it takes to answer.
 */
export async function beforeTeamDelete(teamId: number): Promise<void> {
  const stranded = run(`SELECT user_id FROM team_members o WHERE o.team_id = ? AND o.role = 'owner'
    AND NOT EXISTS (SELECT 1 FROM team_members m WHERE m.user_id = o.user_id AND m.team_id <> o.team_id AND m.status = 'active')`, [teamId])
  if (stranded.length)
    throw new HttpError(409, 'This is your only team, and your account needs one. Delete its projects instead, or delete your account.')
  await db.transaction(async () => {
    await requireSettledTeam(teamId, 'This team')
    await eraseTeamData(teamId)
    const members = run('SELECT user_id FROM team_members WHERE team_id = ? AND status = ?', [teamId, 'active'])
    await giveTeamToStranded(members.map(member => Number(member.user_id)), teamId)
  })
}

/**
 * `config.auth.beforeUserDelete`, in the framework's transaction: the teams
 * nobody else is in go with the person. The framework has already refused an
 * owner whose team has other members and no other owner.
 */
export async function beforeUserDelete(userId: number): Promise<void> {
  const alone = run(`SELECT t.id, t.name FROM teams t WHERE t.id IN (SELECT team_id FROM team_members WHERE user_id = ?)
    AND NOT EXISTS (SELECT 1 FROM team_members m WHERE m.team_id = t.id AND m.user_id <> ?)`, [userId, userId])
  for (const team of alone)
    await requireSettledTeam(Number(team.id), `Your team "${String(team.name)}"`)
  for (const { id } of alone) {
    const teamId = Number(id)
    await eraseTeamData(teamId)
    for (const table of ['team_invitations', 'team_members'])
      run(`DELETE FROM ${table} WHERE team_id = ?`, [teamId])
    const remaining = await deleteTeamReferences(teamId)
    if (remaining.length)
      throw new Error(`Team ${teamId} still has rows in ${remaining.join(', ')}.`)
    run('DELETE FROM teams WHERE id = ?', [teamId])
  }
}

/** Longer than any backup of the engine is kept. */
const REMEMBER_PURGED_DAYS = 90
const STUCK_MS = 86_400_000

/**
 * Have the engine erase what deleted projects left on it. Never throws: what
 * it cannot do now, the PurgeNamespaces job does later, and the operators hear
 * of what it has refused for a day. A finished one is remembered, so that a
 * restored backup cannot bring its documents back (`purgeAgain`).
 */
export async function purgeNamespaces(): Promise<{ purged: number, failed: number }> {
  const result = { purged: 0, failed: 0 }
  if (poolMode() === 'unavailable')
    return result
  for (const { id, namespace } of run('SELECT id, namespace FROM namespace_purges WHERE purged_at IS NULL ORDER BY attempts, id LIMIT 100')) {
    try {
      await dropNamespace(String(namespace))
      run('UPDATE namespace_purges SET purged_at = ? WHERE id = ?', [new Date().toISOString(), id])
      result.purged++
    }
    catch (error) {
      result.failed++
      run('UPDATE namespace_purges SET attempts = attempts + 1 WHERE id = ?', [id])
      log.error(`[erase] the engine still has ${String(namespace)}; it will be asked again`, error)
      // An engine that is down fails for every one of them, slowly.
      if (error instanceof HttpError && error.status === 502)
        break
    }
  }
  return result
}

/** Tell the operators about documents of deleted projects that the engine will not erase, and forget the old ones it did. */
export async function watchPurges(now = Date.now()): Promise<void> {
  run('DELETE FROM namespace_purges WHERE purged_at < ?', [new Date(now - REMEMBER_PURGED_DAYS * 86_400_000).toISOString()])
  const stuck = run('SELECT namespace FROM namespace_purges WHERE purged_at IS NULL AND created_at < ? ORDER BY id LIMIT 20', [sqlDateTime(new Date(now - STUCK_MS))])
  await watch({
    name: 'purges',
    ok: stuck.length === 0,
    after: 1,
    category: 'pool',
    severity: 'critical',
    subject: 'Deleted projects are still on the search engine',
    message: 'Their documents should have been erased a day ago and the engine keeps refusing. The log says why ("[erase]").',
    details: { namespaces: stuck.map(row => String(row.namespace)) },
  })
}

/** Erase again what was erased before and is on the engine now: a restored backup had it. */
export function purgeAgain(onEngine: string[]): string[] {
  const back = new Set(onEngine)
  const again = run('SELECT id, namespace FROM namespace_purges WHERE purged_at IS NOT NULL').filter(row => back.has(String(row.namespace)))
  for (const { id } of again)
    run('UPDATE namespace_purges SET purged_at = NULL, attempts = 0 WHERE id = ?', [id])
  return again.map(row => String(row.namespace))
}
