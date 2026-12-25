/**
 * What a team's plan includes: the features of its tier in
 * config/searchhq.ts `pool.tiers`, the same list config/saas.ts gives Stripe.
 *
 * The plan is read from `team_billings.plan_tier`, the record billing, quotas
 * and namespace provisioning already go by. The framework's `feature:`
 * middleware reads Stripe subscriptions instead, which SearchHQ does not have
 * while paid tiers are gated (`pool.paidTiersEnabled`). Once checkout is live,
 * the subscription webhook should set `plan_tier`, and this keeps working.
 */

import type { PlanFeature } from '../../config/searchhq'
import { config } from '@stacksjs/config'
import { HttpError } from '@stacksjs/error-handling'
import { ensureTeamBilling, getTierSpec } from '../Billing/billing'

export type { PlanFeature }

/** How each gated feature is named to a person who lacks it. */
const FEATURE_LABELS: Partial<Record<PlanFeature, string>> = {
  byoc_clusters: 'dedicated clusters',
  spend_caps: 'spend caps',
  raft_quorum: 'multi-writer Raft clusters',
  priority_support: 'priority support',
}

/** The team's tier and what it includes. */
export async function teamPlan(teamId: number): Promise<{ tier: string, name: string, features: PlanFeature[] }> {
  const billing = await ensureTeamBilling(teamId)
  const tier = getTierSpec(String(billing.planTier ?? 'free'))
  return { tier: tier.id, name: tier.name, features: [...tier.features] }
}

/** Whether the team's plan includes `feature`. */
export async function teamHasFeature(teamId: number, feature: PlanFeature): Promise<boolean> {
  return (await teamPlan(teamId)).features.includes(feature)
}

/** The lowest tier that includes `feature`, for the upgrade message. */
function lowestTierWith(feature: PlanFeature, tiers: ReturnType<typeof getTierSpec>[]): string | null {
  return tiers.find(tier => tier.features.includes(feature))?.name ?? null
}

/**
 * Refuse with 402 unless the team's plan includes `feature`. 402, not 403:
 * the member may do this, the plan does not cover it, and paying fixes it.
 */
export async function requireTeamFeature(teamId: number, feature: PlanFeature): Promise<void> {
  const plan = await teamPlan(teamId)
  if (plan.features.includes(feature))
    return
  const upgradeTo = lowestTierWith(feature, Object.values(config.searchhq.pool.tiers))
  const label = FEATURE_LABELS[feature] ?? feature
  const next = config.searchhq.pool.paidTiersEnabled ? ` Upgrade to ${upgradeTo} or higher in Billing.` : ` It comes with ${upgradeTo}, which is not open yet.`
  throw new HttpError(402, `Your ${plan.name} plan does not include ${label}.${upgradeTo ? next : ''}`)
}
