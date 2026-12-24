import { Action } from '@stacksjs/actions/runtime'
import { config } from '@stacksjs/config'
import { response } from '@stacksjs/router'
import Cluster from '../../Models/Cluster'
import { presentCluster } from '../../Support/clusters'
import { requireTeamId } from '../../Support/projects'

export default new Action({
  name: 'ListClustersAction',
  description: 'List dedicated zig-search clusters belonging to the current team',
  method: 'GET',

  async handle(request) {
    const teamId = await requireTeamId(request)
    const includeDeleted = request.get('deleted') === '1'
    const query = Cluster.where('team_id', teamId)
    const rows = await (includeDeleted ? query : query.whereNull('deleted_at')).orderBy('id', 'desc').get()
    return response.json({
      data: rows.map(presentCluster),
      catalog: {
        sizes: config.searchhq.clusters.sizes,
        regions: config.searchhq.clusters.regions,
        maxReplicas: config.searchhq.clusters.maxReplicas,
      },
    })
  },
})
