import { response, route } from '@stacksjs/router'
import Cluster from '../Models/Cluster'
import PoolNamespace from '../Models/PoolNamespace'
import TeamBilling from '../Models/TeamBilling'
import { clusterStatusPayload } from '../Support/clusters'
import { listRecentOpsAlerts } from '../Support/opsAlerts'

async function safeAll<T>(fn: () => Promise<T[]>): Promise<T[]> {
  try {
    return await fn()
  }
  catch {
    return []
  }
}

/**
 * Local agent routes for the SearchHQ macOS desktop app (including its menu-bar
 * status item) and Craft native mobile screens (Status, Usage, Alerts).
 */
route.get('/api/desktop/status', async () => {
  const clusters = await safeAll(() => Promise.resolve(Cluster.all())) as any[]
  const active = clusters.filter(c => !c.deletedAt && c.status !== 'deleted')
  const degraded = active.filter(c => c.status !== 'healthy')
  const namespaces = await safeAll(() => Promise.resolve(PoolNamespace.all())) as any[]
  const alerts = listRecentOpsAlerts()

  const overall = degraded.length > 0 ? 'degraded' : 'healthy'
  return response.json({
    app: 'SearchHQ',
    ok: overall === 'healthy',
    overall,
    menuBarLabel: degraded.length > 0 ? `SearchHQ (${degraded.length} alert)` : `SearchHQ (${active.length} clusters)`,
    poolNamespaces: namespaces.length,
    clusters: active.map(clusterStatusPayload),
    activeAlertCount: alerts.filter(a => a.severity !== 'info').length,
    checkedAt: new Date().toISOString(),
  })
})

route.get('/api/desktop/usage', async () => {
  const billings = await safeAll(() => Promise.resolve(TeamBilling.all())) as any[]
  const totalSearches = billings.reduce((sum, b) => sum + Number(b.monthlySearches ?? 0), 0)
  const totalOverageCents = billings.reduce((sum, b) => sum + Number(b.overageCents ?? 0), 0)
  const clusters = (await safeAll(() => Promise.resolve(Cluster.all())) as any[]).filter(c => !c.deletedAt && c.status !== 'deleted')
  const hourlyCents = clusters.reduce((sum, c) => sum + Number(c.hourlyCents ?? 0) * (1 + Number(c.replicas ?? 0)), 0)

  return response.json({
    monthlySearches: totalSearches,
    overageCents: totalOverageCents,
    activeClusters: clusters.length,
    dedicatedHourlyCents: hourlyCents,
    updatedAt: new Date().toISOString(),
  })
})

route.get('/api/desktop/alerts', () => {
  return response.json({
    alerts: listRecentOpsAlerts(),
  })
})
