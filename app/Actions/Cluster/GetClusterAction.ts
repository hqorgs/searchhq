import { Action } from '@stacksjs/actions/runtime'
import { response } from '@stacksjs/router'
import { findTeamCluster, presentCluster } from '../../Support/clusters'

export default new Action({
  name: 'GetClusterAction',
  description: 'Get details of a dedicated cluster belonging to the current team',
  method: 'GET',

  async handle(request) {
    const cluster = await findTeamCluster(request, String(request.getParam('cluster')))
    return response.json({ data: presentCluster(cluster) })
  },
})
