import { Action } from '@stacksjs/actions/runtime'
import { config } from '@stacksjs/config'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { schema } from '@stacksjs/validation/runtime'
import { calculateInvoicePreview, ensureTeamBilling } from '../../Billing/billing'
import Cluster from '../../Models/Cluster'
import { auditCluster } from '../../Support/audit'
import { requireTeamFeature } from '../../Support/plan-features'
import { buildClusterPlan, clusterHostname, findClusterProvider, findClusterRegion, findClusterSize, presentCluster, uniqueClusterSlug, validateClusterVersion, validateConsensusMode, validateProxyEngine, validateReplicas } from '../../Support/clusters'
import { requireTeamId, withUniqueSlug } from '../../Support/projects'

/** Refuses a cluster past the team's limit; with `madeId`, takes that one, just made, back. */
export async function requireRoomForCluster(teamId: number, madeId?: number): Promise<void> {
  const { maxPerTeam } = config.searchhq.clusters
  const live = (await Cluster.where('team_id', teamId).get()).filter(c => !c.deletedAt && c.status !== 'deleted')
  const counted = madeId === undefined ? live.length + 1 : live.filter(c => Number(c.id) <= madeId).length
  if (counted <= maxPerTeam)
    return
  if (madeId !== undefined)
    await Cluster.delete(madeId)
  throw new HttpError(409, `A team can have ${maxPerTeam} dedicated clusters. Delete one to create another.`)
}

export default new Action({
  name: 'CreateClusterAction',
  description: 'Plan a dedicated zig-search cluster for a cloud account of the customer',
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

    await requireRoomForCluster(teamId)

    // A team at its spend cap gets no new hourly charges.
    const billing = await ensureTeamBilling(teamId)
    if ((await calculateInvoicePreview(billing, teamId)).capReached)
      throw new HttpError(402, 'Your team has reached its monthly spend cap. Raise it in Billing to create a cluster.')

    const sizeSpec = findClusterSize(String(request.get('size')))
    const regionSpec = findClusterRegion(String(request.get('region')))
    if (!regionSpec.orderable)
      throw new HttpError(422, `${regionSpec.label} has no servers to order for a new cluster. Choose another region.`)
    const providerParam = request.get('provider') ? String(request.get('provider')) : undefined
    const providerSpec = findClusterProvider(providerParam, regionSpec.id)
    const proxyEngine = validateProxyEngine(request.get('proxy_engine'))
    const consensus = validateConsensusMode(request.get('consensus'))
    // A Raft quorum is a plan feature of its own, above `byoc_clusters` (routes/api.ts).
    if (consensus === 'raft')
      await requireTeamFeature(teamId, 'raft_quorum')
    const replicas = validateReplicas(request.get('replicas') ?? (consensus === 'raft' ? 2 : 0), consensus)
    const version = validateClusterVersion(request.get('version'))
    const cluster = await withUniqueSlug(() => uniqueClusterSlug(teamId, name), async (slug) => {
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

      return await Cluster.create({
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
        // Billing starts when a provisioner reports it running (markClusterRunning).
        status: 'provisioning',
        planJson: JSON.stringify(plan),
      })
    })

    // Two requests at once both saw room for one more: the one past the limit goes again.
    await requireRoomForCluster(teamId, Number(cluster.id))

    await auditCluster('created', teamId, cluster, {
      properties: {
        provider: providerSpec.id,
        region: regionSpec.id,
        size: sizeSpec.id,
        replicas: Number(cluster.replicas),
        consensus,
        version,
      },
    })

    return response.json({ data: presentCluster(cluster) }, 201)
  },
})
