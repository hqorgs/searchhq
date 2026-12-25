import { Action } from '@stacksjs/actions/runtime'
import { response } from '@stacksjs/router'
import { findTeamProject } from '../../Support/projects'
import { listStopwords } from '../../Support/zigSearchPool'

export default new Action({
  name: 'ListStopwordsAction',
  description: 'List the stopword sets of a project',
  method: 'GET',

  async handle(request) {
    const project = await findTeamProject(request, String(request.getParam('project')))
    return response.json({ data: await listStopwords(project) })
  },
})
