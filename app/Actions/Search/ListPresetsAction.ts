import { Action } from '@stacksjs/actions/runtime'
import { response } from '@stacksjs/router'
import { findTeamProject } from '../../Support/projects'
import { listPresets } from '../../Support/zigSearchPool'

export default new Action({
  name: 'ListPresetsAction',
  description: 'List the search presets of a project',
  method: 'GET',

  async handle(request) {
    const project = await findTeamProject(request, String(request.getParam('project')))
    return response.json({ data: await listPresets(project) })
  },
})
