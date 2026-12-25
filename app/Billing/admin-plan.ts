import { adminEmails } from '@stacksjs/auth'
import { log } from '@stacksjs/logging'
import { auditBilling } from '../Support/audit'
import { ADMIN_PLAN } from '../Support/plans'
import { ensureTeamBilling } from './billing'
import { run, sqlNow } from './sql'

/**
 * The teams owned by SearchHQ's admins (`admins` in config/auth.ts) and by
 * nobody else. A customer who made an admin a second owner would otherwise
 * get their own team for nothing.
 */
function adminTeams(): number[] {
  const emails = adminEmails()
  if (!emails.length)
    return []
  const admins = run(`SELECT id FROM users WHERE email_verified_at IS NOT NULL AND LOWER(email) IN (${emails.map(() => '?').join(', ')})`, emails).map(row => Number(row.id))
  if (!admins.length)
    return []
  const ids = admins.map(() => '?').join(', ')
  return run(`SELECT DISTINCT team_id FROM team_members m WHERE role = 'owner' AND status = 'active' AND user_id IN (${ids})
    AND NOT EXISTS (SELECT 1 FROM team_members o WHERE o.team_id = m.team_id AND o.role = 'owner' AND o.user_id NOT IN (${ids}))`, [...admins, ...admins]).map(row => Number(row.team_id))
}

/**
 * Put the admins' teams on the Admin plan, and move a team that is no longer
 * theirs to Free when its month ends: nothing it used until then is billed. A
 * team that pays keeps what it pays for until its subscription is over.
 */
export async function syncAdminPlans(now = new Date()): Promise<{ given: number, ending: number }> {
  const result = { given: 0, ending: 0 }
  const teams = adminTeams()
  for (const teamId of teams) {
    try {
      // The months before this one close on the plan they were on.
      const billing = await ensureTeamBilling(teamId, now, true)
      const from = String(billing.planTier)
      if (billing.stripeSubscriptionId || (from === ADMIN_PLAN && !billing.pendingPlanTier))
        continue
      const given = run(`UPDATE team_billings SET plan_tier = ?, pending_plan_tier = NULL, plan_fee_cents = NULL, spend_cap_cents = NULL, overage_cents = 0, usage_notice_percent = 0, cap_alert_sent_at = NULL, updated_at = ?
        WHERE id = ? AND stripe_subscription_id IS NULL RETURNING id`, [ADMIN_PLAN, sqlNow(now), billing.id])
      if (!given.length)
        continue
      result.given++
      await auditBilling('plan_changed', teamId, billing, { properties: { tier: ADMIN_PLAN }, changes: { planTier: { from, to: ADMIN_PLAN } } })
    }
    catch (error) {
      log.error(`[billing] could not give team ${teamId} the Admin plan`, error)
    }
  }
  for (const row of run('SELECT id, team_id FROM team_billings WHERE plan_tier = ? AND pending_plan_tier IS NULL', [ADMIN_PLAN])) {
    const teamId = Number(row.team_id)
    if (teams.includes(teamId))
      continue
    run('UPDATE team_billings SET pending_plan_tier = ?, updated_at = ? WHERE id = ?', ['free', sqlNow(now), row.id])
    result.ending++
    await auditBilling('plan_changed', teamId, { id: row.id }, { properties: { tier: 'free' }, changes: { pendingPlanTier: { from: null, to: 'free' } } })
  }
  return result
}
