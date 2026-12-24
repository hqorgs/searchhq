import { Action } from '@stacksjs/actions/runtime'
import { response } from '@stacksjs/router'
import { findTeamProject } from '../../Support/projects'
import { listCurations } from '../../Support/zigSearchPool'

export default new Action({
  name: 'ListCurationsAction',
  description: 'List the curation rules of a collection',
  method: 'GET',

  async handle(request) {
    const project = await findTeamProject(request, String(request.getParam('project')))
    return response.json({ data: await listCurations(project, String(request.getParam('collection'))) })
  },
})
