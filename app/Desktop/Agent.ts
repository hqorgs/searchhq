import type { TeamAuthRequest } from '@stacksjs/auth'
import { response, route } from '@stacksjs/router'
import Cluster from '../Models/Cluster'
import PoolNamespace from '../Models/PoolNamespace'
import TeamBilling from '../Models/TeamBilling'
import { clusterStatusPayload } from '../Support/clusters'
import { listRecentOpsAlerts } from '../Support/opsAlerts'
import { requireTeamId } from '../Support/projects'

async function liveClusters(teamId: number): Promise<any[]> {
  const rows = await Cluster.where('team_id', teamId).get() as any[]
  return rows.filter(c => !c.deletedAt && c.status !== 'deleted')
}

/**
 * Local agent routes for the SearchHQ macOS desktop app (including its menu-bar
 * status item) and Craft native mobile screens (Status, Usage, Alerts).
 *
 * Each answers for the signed-in user's current team only, as the dashboard
 * does: one team never sees another's clusters, usage or alerts.
 */
route.group({ prefix: '/api/desktop', middleware: ['auth', 'team'] }, () => {
  route.get('/status', async (request: TeamAuthRequest) => {
    const teamId = await requireTeamId(request)
    const active = await liveClusters(teamId)
    const degraded = active.filter(c => c.status !== 'healthy')
    const namespaces = await PoolNamespace.where('team_id', teamId).count()
    const alerts = listRecentOpsAlerts(teamId)

    const overall = degraded.length > 0 ? 'degraded' : 'healthy'
    return response.json({
      app: 'SearchHQ',
      ok: overall === 'healthy',
      overall,
      menuBarLabel: degraded.length > 0 ? `SearchHQ (${degraded.length} alert)` : `SearchHQ (${active.length} clusters)`,
      poolNamespaces: Number(namespaces),
      clusters: active.map(clusterStatusPayload),
      activeAlertCount: alerts.filter(a => a.severity !== 'info').length,
      checkedAt: new Date().toISOString(),
    })
  })

  route.get('/usage', async (request: TeamAuthRequest) => {
    const teamId = await requireTeamId(request)
    const billing: any = await TeamBilling.where('team_id', teamId).first()
    const clusters = await liveClusters(teamId)
    const hourlyCents = clusters.reduce((sum, c) => sum + Number(c.hourlyCents ?? 0) * (1 + Number(c.replicas ?? 0)), 0)

    return response.json({
      monthlySearches: Number(billing?.monthlySearches ?? 0),
      overageCents: Number(billing?.overageCents ?? 0),
      activeClusters: clusters.length,
      dedicatedHourlyCents: hourlyCents,
      updatedAt: new Date().toISOString(),
    })
  })

  route.get('/alerts', async (request: TeamAuthRequest) => {
    return response.json({
      alerts: listRecentOpsAlerts(await requireTeamId(request)),
    })
  })
})
