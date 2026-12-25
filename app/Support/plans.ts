import type { PlanFeature } from '../../config/searchhq'
import type { PoolTierId } from './pool/types'
import { config } from '@stacksjs/config'

/** The plan of the teams SearchHQ's own admins own: no limits and no charges. */
export const ADMIN_PLAN = 'admin'

export interface PlanSpec {
  id: PoolTierId
  name: string
  comingSoon: boolean
  monthlyCents: number
  /** For this and every limit below, 0 is no limit, as it is to the engine. */
  maxProjects: number
  maxCollections: number
  maxDocuments: number
  searchesPerSecond: number
  includedSearches: number
  overageCentsPer100k: number
  allowOverage: boolean
  features: readonly PlanFeature[]
}

/**
 * A team's plan by its id, Free for one that is gone. The Admin plan is not one
 * of `pool.tiers`: those are the plans on sale, which the pricing page and
 * Stripe are given. app/Billing/admin-plan.ts gives it.
 */
export function planSpec(id: string): PlanSpec {
  const tiers = config.searchhq.pool.tiers
  if (id === ADMIN_PLAN) {
    return {
      id: ADMIN_PLAN,
      name: 'Admin',
      comingSoon: false,
      monthlyCents: 0,
      maxProjects: 0,
      maxCollections: 0,
      maxDocuments: 0,
      searchesPerSecond: 0,
      includedSearches: 0,
      overageCentsPer100k: 0,
      allowOverage: true,
      features: tiers.scale.features,
    }
  }
  const known = (Object.hasOwn(tiers, id) ? id : 'free') as keyof typeof tiers
  return { ...tiers[known], id: known }
}
