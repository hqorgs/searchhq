import { Action } from '@stacksjs/actions/runtime'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import Cluster from '../../Models/Cluster'
import { buildClusterPlan, findTeamCluster, parseClusterPlan, presentCluster } from '../../Support/clusters'

export default new Action({
  name: 'ReplaceClusterAction',
  description: 'Perform a blue/green replacement of a dedicated cluster node (optional version upgrade)',
  method: 'POST',

  async handle(request) {
    const cluster = await findTeamCluster(request, String(request.getParam('cluster')))
    if (cluster.deletedAt || cluster.status === 'deleted')
      throw new HttpError(409, 'Deleted clusters cannot be replaced.')

    const prevPlan = parseClusterPlan(cluster)
    const version = request.get('version') ? String(request.get('version')).trim() : String(cluster.version ?? 'latest')
    const plan = buildClusterPlan({
      action: 'replace',
      slug: String(cluster.slug),
      hostname: String(cluster.hostname),
      provider: prevPlan?.provider,
      region: String(cluster.region),
      size: String(cluster.size),
      replicas: Number(cluster.replicas ?? 0),
      consensus: prevPlan?.consensus?.mode,
      proxyEngine: prevPlan?.optimizations?.proxyEngine,
      version,
    })

    await cluster.update({
      version,
      status: 'healthy',
      planJson: JSON.stringify(plan),
      lastHealthCheckAt: new Date().toISOString(),
    })

    const updated = await Cluster.find(cluster.id)
    return response.json({ data: presentCluster(updated) })
  },
})
