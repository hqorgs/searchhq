import { Action } from '@stacksjs/actions/runtime'
import { response } from '@stacksjs/router'
import { clusterStatusPayload, findTeamCluster } from '../../Support/clusters'

/** The status of one of the team's clusters, with the hostname, zones and peers the public page leaves out. */
export default new Action({
  name: 'TeamClusterStatusAction',
  description: 'Return the full health and node status of one of the team\'s dedicated clusters',
  method: 'GET',

  async handle(request) {
    return response.json({ data: clusterStatusPayload(await findTeamCluster(request, String(request.getParam('cluster')))) })
  },
})
