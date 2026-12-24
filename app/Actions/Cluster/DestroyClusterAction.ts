import { Action } from '@stacksjs/actions/runtime'
import { response } from '@stacksjs/router'
import { closeClusterSegment } from '../../Billing/billing'
import Cluster from '../../Models/Cluster'
import { auditCluster } from '../../Support/audit'
import { buildClusterPlan, changeCluster, findTeamCluster, parseClusterPlan, presentCluster } from '../../Support/clusters'

export default new Action({
  name: 'DestroyClusterAction',
  description: 'Snapshot and destroy a dedicated cluster',
  method: 'DELETE',

  async handle(request) {
    const cluster = await findTeamCluster(request, String(request.getParam('cluster')))
    if (!cluster.deletedAt) {
      const prevPlan = parseClusterPlan(cluster)
      const plan = buildClusterPlan({
        action: 'destroy',
        slug: String(cluster.slug),
        hostname: String(cluster.hostname),
        provider: prevPlan?.provider,
        region: String(cluster.region),
        size: String(cluster.size),
        replicas: Number(cluster.replicas ?? 0),
        consensus: prevPlan?.consensus?.mode,
        proxyEngine: prevPlan?.optimizations?.proxyEngine,
        version: String(cluster.version ?? 'latest'),
      })
      const deletedAt = new Date()
      await changeCluster(cluster, {
        status: 'deleted',
        deletedAt: deletedAt.toISOString(),
        planJson: JSON.stringify(plan),
      })
      await closeClusterSegment(Number(cluster.id), deletedAt)
      await auditCluster('destroyed', Number(cluster.team_id), cluster, {
        properties: {
          region: String(cluster.region),
          size: String(cluster.size),
        },
      })
    }
    const updated = await Cluster.find(cluster.id) ?? cluster
    return response.json({ data: presentCluster(updated) })
  },
})
