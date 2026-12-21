import { Action } from '@stacksjs/actions/runtime'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { repriceClusterSegment } from '../../Billing/billing'
import Cluster from '../../Models/Cluster'
import { auditCluster } from '../../Support/audit'
import { requireTeamFeature } from '../../Support/plan-features'
import { buildClusterPlan, findClusterSize, findTeamCluster, parseClusterPlan, presentCluster, validateConsensusMode, validateReplicas } from '../../Support/clusters'

export default new Action({
  name: 'ResizeClusterAction',
  description: 'Resize a dedicated cluster to a new compute size or replica count',
  method: 'POST',

  async handle(request) {
    const cluster = await findTeamCluster(request, String(request.getParam('cluster')))
    if (cluster.deletedAt || cluster.status === 'deleted')
      throw new HttpError(409, 'Deleted clusters cannot be resized.')

    const prevPlan = parseClusterPlan(cluster)
    const sizeId = request.get('size') ? String(request.get('size')) : String(cluster.size)
    const sizeSpec = findClusterSize(sizeId)
    const consensus = request.get('consensus') !== undefined
      ? validateConsensusMode(request.get('consensus'))
      : (prevPlan?.consensus?.mode ?? 'single-writer')
    const replicas = request.get('replicas') !== undefined ? validateReplicas(request.get('replicas')) : Number(cluster.replicas ?? 0)
    // Changing a Raft cluster, or turning one into Raft, needs the plan feature.
    if (consensus === 'raft')
      await requireTeamFeature(Number(cluster.team_id), 'raft_quorum')

    const plan = buildClusterPlan({
      action: 'resize',
      slug: String(cluster.slug),
      hostname: String(cluster.hostname),
      provider: prevPlan?.provider,
      region: String(cluster.region),
      size: sizeSpec.id,
      previousSize: String(cluster.size),
      replicas,
      consensus,
      proxyEngine: prevPlan?.optimizations?.proxyEngine,
      version: String(cluster.version ?? 'latest'),
    })

    await cluster.update({
      size: sizeSpec.id,
      replicas: plan.replicas,
      vcpus: sizeSpec.vcpus,
      memoryMb: sizeSpec.memoryMb,
      storageGb: sizeSpec.storageGb,
      hourlyCents: sizeSpec.hourlyCents,
      planJson: JSON.stringify(plan),
    })

    const updated = await Cluster.find(cluster.id)
    // Hours from here bill at the new size; the ones before keep the old price.
    await repriceClusterSegment(updated ?? cluster)
    await auditCluster('resized', Number(cluster.team_id), updated ?? cluster, {
      properties: {
        replicas: plan.replicas,
        consensus,
      },
      changes: {
        size: { from: String(cluster.size), to: sizeSpec.id },
      },
    })
    return response.json({ data: presentCluster(updated) })
  },
})
