import { Action } from '@stacksjs/actions/runtime'
import { response } from '@stacksjs/router'
import { schema } from '@stacksjs/validation/runtime'
import Cluster from '../../Models/Cluster'
import { auditCluster } from '../../Support/audit'
import { requireTeamFeature } from '../../Support/plan-features'
import { buildClusterPlan, clusterHostname, findClusterProvider, findClusterRegion, findClusterSize, presentCluster, uniqueClusterSlug, validateClusterVersion, validateConsensusMode, validateProxyEngine, validateReplicas } from '../../Support/clusters'
import { requireTeamId } from '../../Support/projects'

export default new Action({
  name: 'CreateClusterAction',
  description: 'Provision a dedicated zig-search cluster via ts-cloud lifecycle plan',
  method: 'POST',

  validations: {
    name: { rule: schema.string().required().min(1).max(100), message: 'A cluster name of 1 to 100 characters is required.' },
    size: { rule: schema.string().required(), message: 'Choose a cluster size.' },
    region: { rule: schema.string().required(), message: 'Choose a cluster region.' },
  },

  async handle(request) {
    const teamId = await requireTeamId(request)
    const name = String(request.get('name') ?? '').trim()
    if (!name)
      return response.error('A cluster name of 1 to 100 characters is required.', 422)

    const sizeSpec = findClusterSize(String(request.get('size')))
    const regionSpec = findClusterRegion(String(request.get('region')))
    const providerParam = request.get('provider') ? String(request.get('provider')) : undefined
    const providerSpec = findClusterProvider(providerParam, regionSpec.id)
    const proxyEngine = validateProxyEngine(request.get('proxy_engine'))
    const consensus = validateConsensusMode(request.get('consensus'))
    // A Raft quorum is a plan feature of its own, above `byoc_clusters` (routes/api.ts).
    if (consensus === 'raft')
      await requireTeamFeature(teamId, 'raft_quorum')
    const replicas = validateReplicas(request.get('replicas') ?? (consensus === 'raft' ? 2 : 0))
    const version = validateClusterVersion(request.get('version') ?? '0.1.1')
    const slug = await uniqueClusterSlug(teamId, name)
    const hostname = clusterHostname(teamId, slug)

    const plan = buildClusterPlan({
      action: 'create',
      slug,
      hostname,
      provider: providerSpec.id,
      region: regionSpec.id,
      size: sizeSpec.id,
      replicas,
      consensus,
      version,
      proxyEngine,
    })

    const now = new Date().toISOString()
    const cluster = await Cluster.create({
      team_id: teamId,
      name,
      slug,
      region: regionSpec.id,
      size: sizeSpec.id,
      replicas: plan.replicas,
      vcpus: sizeSpec.vcpus,
      memoryMb: sizeSpec.memoryMb,
      storageGb: sizeSpec.storageGb,
      hourlyCents: sizeSpec.hourlyCents,
      hostname,
      version,
      status: 'healthy',
      planJson: JSON.stringify(plan),
      lastHealthCheckAt: now,
    })

    await auditCluster('created', teamId, cluster, {
      properties: {
        provider: providerSpec.id,
        region: regionSpec.id,
        size: sizeSpec.id,
        replicas: plan.replicas,
        consensus,
        version,
      },
    })

    return response.json({ data: presentCluster(cluster) }, 201)
  },
})
