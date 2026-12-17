import { Action } from '@stacksjs/actions/runtime'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import Cluster from '../../Models/Cluster'
import { clusterStatusPayload } from '../../Support/clusters'

/**
 * Per-cluster status payload, usable by both the dashboard and the cluster's
 * status page (`/status/{cluster}`). Accepts UUID or slug.
 */
export default new Action({
  name: 'ClusterStatusAction',
  description: 'Return live health and node status for a dedicated cluster',
  method: 'GET',

  async handle(request) {
    const key = String(request.getParam('cluster') ?? '').trim()
    if (!key)
      throw new HttpError(404, 'Cluster not found.')
    const cluster = await Cluster.where('uuid', key).first() || await Cluster.where('slug', key).first()
    if (!cluster)
      throw new HttpError(404, 'Cluster not found.')
    return response.json({ data: clusterStatusPayload(cluster) })
  },
})
