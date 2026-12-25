import { Action } from '@stacksjs/actions/runtime'
import { response } from '@stacksjs/router'
import { findTeamProject } from '../../Support/projects'
import { listAliases } from '../../Support/zigSearchPool'

export default new Action({
  name: 'ListAliasesAction',
  description: 'List the aliases of a project',
  method: 'GET',

  async handle(request) {
    const project = await findTeamProject(request, String(request.getParam('project')))
    return response.json({ data: await listAliases(project) })
  },
})
