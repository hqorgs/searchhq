import type { PlanFeature } from '../Support/plan-features'
import { resolveMembershipForUser } from '@stacksjs/auth'
import { authenticatedUser } from '@stacksjs/auth/middleware'
import { config } from '@stacksjs/config'
import { HttpError } from '@stacksjs/error-handling'
import { Middleware } from '@stacksjs/router'
import { requireTeamFeature } from '../Support/plan-features'

/**
 * Plan Middleware
 *
 * Admits a request only when the current team's plan includes a feature:
 * `plan:byoc_clusters`. The plan is the team's tier in `team_billings`
 * (app/Support/plan-features.ts says why not the framework's `feature:`).
 * Refuses with 402 naming the lowest plan that includes it.
 *
 * Usage:
 * route.post('/clusters', 'Actions/Cluster/CreateClusterAction').middleware(['auth', 'team', 'plan:byoc_clusters'])
 */
export default new Middleware({
  name: 'plan',
  // After auth and team, which say whose plan.
  priority: 4,

  async handle(request) {
    const feature = request._middlewareParams?.plan as string | undefined
    const known = new Set<string>(Object.values(config.searchhq.pool.tiers).flatMap(tier => [...tier.features]))
    if (!feature || !known.has(feature))
      throw new HttpError(500, `The plan middleware needs a feature a plan can include: plan:<feature>, got "${feature ?? ''}".`)

    const user = await authenticatedUser(request)
    if (!user)
      throw new HttpError(401, 'Unauthenticated.')
    const membership = await resolveMembershipForUser(user.id, request)
    if (!membership?.teamId)
      throw new HttpError(403, 'You must belong to a team to access this resource.')

    await requireTeamFeature(Number(membership.teamId), feature as PlanFeature)
  },
})
