import { Action } from '@stacksjs/actions/runtime'
import { response } from '@stacksjs/router'
import { findTeamProject } from '../../Support/projects'
import { listCollections } from '../../Support/zigSearchPool'

export default new Action({
  name: 'ListCollectionsAction',
  description: 'List search collections in a project namespace',
  method: 'GET',

  async handle(request) {
    const project = await findTeamProject(request, String(request.getParam('project')))
    const collections = await listCollections(project)
    return response.json({ data: collections })
  },
})
