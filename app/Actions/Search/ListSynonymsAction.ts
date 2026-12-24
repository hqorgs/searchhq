import { Action } from '@stacksjs/actions/runtime'
import { response } from '@stacksjs/router'
import { findTeamProject } from '../../Support/projects'
import { listSynonyms } from '../../Support/zigSearchPool'

export default new Action({
  name: 'ListSynonymsAction',
  description: 'List the synonym rules of a collection',
  method: 'GET',

  async handle(request) {
    const project = await findTeamProject(request, String(request.getParam('project')))
    return response.json({ data: await listSynonyms(project, String(request.getParam('collection'))) })
  },
})
