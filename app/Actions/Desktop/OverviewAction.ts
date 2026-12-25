import type { TeamAuthRequest } from '@stacksjs/auth'
import { Action } from '@stacksjs/actions/runtime'
import { resolveMembershipForUser } from '@stacksjs/auth'
import { authenticatedUser } from '@stacksjs/auth/middleware'
import { response } from '@stacksjs/router'
import { dedicatedCentsSoFar, ensureTeamBilling, getTierSpec, usageLimit } from '../../Billing/billing'
import { ADMIN_PLAN } from '../../Support/plans'
import Cluster from '../../Models/Cluster'
import ClusterUsageSegment from '../../Models/ClusterUsageSegment'
import Project from '../../Models/Project'
import Team from '../../Models/Team'
import { requireTeamId } from '../../Support/projects'
import { roleCan } from '../../Support/team-permissions'

interface OverviewAlert { id: string, severity: 'warning' | 'critical', subject: string, message: string }

/**
 * What the Mac app and its menu bar show, in one answer so that no two numbers
 * on screen come from different moments. Alerts are worked out from the state
 * the team can see for itself: operator alerts are never part of it.
 */
export default new Action({
  name: 'DesktopOverviewAction',
  description: 'The current team\'s clusters, search usage and open alerts, for the Mac app',
  method: 'GET',

  async handle(request: TeamAuthRequest) {
    const teamId = await requireTeamId(request)
    const user = await authenticatedUser(request)
    const membership = user?.id ? await resolveMembershipForUser(Number(user.id), request) : null
    // Money is for the roles that may open Billing.
    const seesBilling = roleCan(membership?.role, 'billing.view')
    const [team, projects, allClusters, segments, billing] = await Promise.all([
      Team.find(teamId),
      Project.where('team_id', teamId).whereNull('archived_at').count(),
      Cluster.where('team_id', teamId).get(),
      ClusterUsageSegment.where('team_id', teamId).whereNull('ended_at').get(),
      ensureTeamBilling(teamId),
    ])
    const clusters = allClusters.filter(cluster => !cluster.deletedAt && cluster.status !== 'deleted')
    const tier = getTierSpec(String(billing.planTier ?? 'free'))
    const limit = usageLimit(billing, await dedicatedCentsSoFar(teamId, billing))

    const alerts: OverviewAlert[] = []
    if (limit && limit.percent >= 80) {
      alerts.push({
        id: 'usage-limit',
        severity: limit.reached ? 'critical' : 'warning',
        subject: limit.reached ? 'Search limit reached' : 'Close to your search limit',
        message: limit.by === 'cap' && !seesBilling ? 'Your team is close to its monthly spend limit. An owner can raise it in Billing.' : limit.message,
      })
    }
    for (const cluster of clusters) {
      // A planned cluster has no machines yet, so there is nothing to be wrong.
      if (cluster.status !== 'healthy' && cluster.status !== 'provisioning')
        alerts.push({ id: `cluster-${cluster.uuid}`, severity: 'critical', subject: `${cluster.name} is ${cluster.status}`, message: `The cluster in ${cluster.region} is not reporting healthy.` })
    }

    return response.json({
      data: {
        team: String(team?.name ?? ''),
        checkedAt: new Date().toISOString(),
        projects: Number(projects),
        clusters: clusters.map(cluster => ({
          id: String(cluster.uuid),
          name: String(cluster.name),
          region: String(cluster.region),
          size: String(cluster.size),
          hostname: String(cluster.hostname),
          status: cluster.status === 'provisioning' ? 'planned' : String(cluster.status),
        })),
        usage: {
          searches: Number(billing.monthlySearches ?? 0),
          includedSearches: tier.includedSearches,
          plan: seesBilling ? tier.name : null,
          limitPercent: limit?.percent ?? null,
          // Only what is being billed now: a planned cluster costs nothing.
          dedicatedHourlyCents: seesBilling ? tier.id === ADMIN_PLAN ? 0 : segments.reduce((sum, segment) => sum + Number(segment.rateCents), 0) : null,
        },
        alerts,
      },
    }, { headers: { 'Cache-Control': 'private, no-store' } })
  },
})
