import { listApiKeys, revokeApiKey } from '@stacksjs/auth'
import { db } from '@stacksjs/database'
import { deleteTeamReferences } from '@stacksjs/defaults/app/Actions/Teams/delete-team-references.ts'
import { HttpError } from '@stacksjs/error-handling'
import { log } from '@stacksjs/logging'
import { run } from '../Billing/sql'
import { projectOwner } from './apiKeys'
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
  run('INSERT INTO namespace_purges (namespace) SELECT namespace FROM pool_namespaces WHERE project_id = ? ON CONFLICT (namespace) DO NOTHING', [projectId])
  for (const table of ['search_query_logs', 'project_search_days', 'pool_namespaces'])
    run(`DELETE FROM ${table} WHERE project_id = ?`, [projectId])
  run('DELETE FROM api_keys WHERE owner_type = ? AND owner_id = ?', [projectOwner(projectId).type, String(projectId)])
  run('UPDATE teams SET default_project_id = NULL WHERE default_project_id = ?', [projectId])
  run('DELETE FROM projects WHERE id = ?', [projectId])
}

/** Refuses while something of the team's still runs or is still to be paid. */
async function requireSettledTeam(teamId: number, team: string): Promise<void> {
  if (run('SELECT id FROM clusters WHERE team_id = ? AND deleted_at IS NULL LIMIT 1', [teamId]).length)
    throw new HttpError(409, `${team} still has a dedicated cluster. Delete it first, so that nothing keeps running in your cloud account.`)
  if (await resolveTeamPlanTier(teamId) !== 'free')
    throw new HttpError(409, `${team} is on a paid plan. Change it to Free under Billing, and delete it once the paid month has ended.`)
}

/** Everything SearchHQ keeps for a team, but not the team or its members. Call it in a transaction. */
async function eraseTeamData(teamId: number): Promise<void> {
  for (const { id } of run('SELECT id FROM projects WHERE team_id = ?', [teamId]))
    await eraseProject(Number(id))
  for (const table of ['search_query_logs', 'project_search_days', 'cluster_usage_segments', 'clusters', 'team_billings'])
    run(`DELETE FROM ${table} WHERE team_id = ?`, [teamId])
  // An invoice that asked for money is a record we must keep, without whose it was.
  run('DELETE FROM billing_periods WHERE team_id = ? AND total_cents = 0', [teamId])
  run('UPDATE billing_periods SET team_id = NULL WHERE team_id = ?', [teamId])
  run('DELETE FROM outbound_webhook_deliveries WHERE endpoint_id IN (SELECT id FROM outbound_webhook_endpoints WHERE owner_type = ? AND owner_id = ?)', ['Team', String(teamId)])
  run('DELETE FROM outbound_webhook_endpoints WHERE owner_type = ? AND owner_id = ?', ['Team', String(teamId)])
  // Who agreed to the terms, and when, is ours to be able to show.
  run('DELETE FROM activities WHERE team_id = ? AND type <> ?', [teamId, 'account.terms_accepted'])
}

/**
 * `config.auth.teams.beforeDelete`: the framework then deletes the members,
 * the invitations and the team itself.
 */
export async function beforeTeamDelete(teamId: number): Promise<void> {
  // The dashboard shows nothing to a person without a team, and has no way to make one.
  const stranded = run(`SELECT user_id FROM team_members o WHERE o.team_id = ? AND o.role = 'owner'
    AND NOT EXISTS (SELECT 1 FROM team_members m WHERE m.user_id = o.user_id AND m.team_id <> o.team_id AND m.status = 'active')`, [teamId])
  if (stranded.length)
    throw new HttpError(409, 'This is your only team, and your account needs one. Delete its projects instead, or delete your account.')
  await db.transaction(async () => {
    await requireSettledTeam(teamId, 'This team')
    await eraseTeamData(teamId)
  })
  await purgeNamespaces()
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

/**
 * Have the engine erase what deleted projects left on it. Never throws: what
 * it cannot do now, the PurgeNamespaces job does later.
 */
export async function purgeNamespaces(): Promise<{ purged: number, failed: number }> {
  const result = { purged: 0, failed: 0 }
  if (poolMode() === 'unavailable')
    return result
  for (const { id, namespace } of run('SELECT id, namespace FROM namespace_purges ORDER BY id LIMIT 100')) {
    try {
      await dropNamespace(String(namespace))
      run('DELETE FROM namespace_purges WHERE id = ?', [id])
      result.purged++
    }
    catch (error) {
      result.failed++
      log.error(`[erase] the engine still has ${String(namespace)}; it will be asked again`, error)
      // An engine that is down fails for every one of them, slowly.
      if (error instanceof HttpError && error.status === 502)
        break
    }
  }
  return result
}
