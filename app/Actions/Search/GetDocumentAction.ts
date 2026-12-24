import { Action } from '@stacksjs/actions/runtime'
import { response } from '@stacksjs/router'
import { findTeamProject } from '../../Support/projects'
import { getDocument } from '../../Support/zigSearchPool'

export default new Action({
  name: 'GetDocumentAction',
  description: 'One document of a collection, by its id',
  method: 'GET',

  async handle(request) {
    const project = await findTeamProject(request, String(request.getParam('project')))
    return response.json({ data: await getDocument(project, String(request.getParam('collection') ?? ''), String(request.getParam('doc') ?? '')) })
  },
})
