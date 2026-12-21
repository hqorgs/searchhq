import { Action } from '@stacksjs/actions/runtime'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { findPublicCluster, publicClusterStatus } from '../../Support/clusters'

/**
 * Public status for one dedicated cluster, the data behind `/status/{cluster}`.
 * Looked up by uuid only, never slug, and redacted to health and node roles.
 */
export default new Action({
  name: 'ClusterStatusAction',
  description: 'Return public health and node status for a dedicated cluster',
  method: 'GET',

  async handle(request) {
    const cluster = await findPublicCluster(String(request.getParam('cluster') ?? ''))
    if (!cluster)
      throw new HttpError(404, 'Cluster not found.')
    return response.json({ data: publicClusterStatus(cluster) })
  },
})
