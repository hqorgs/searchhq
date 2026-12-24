import { Action } from '@stacksjs/actions/runtime'
import { response } from '@stacksjs/router'
import { wholeNumber } from '../../Support/input'
import { findTeamProject } from '../../Support/projects'
import { listDocuments } from '../../Support/zigSearchPool'

export default new Action({
  name: 'ListDocumentsAction',
  description: 'Browse documents in a collection',
  method: 'GET',

  async handle(request) {
    const project = await findTeamProject(request, String(request.getParam('project')))
    const collection = String(request.getParam('collection') ?? '')
    const limit = wholeNumber(request.get('limit'), 'limit', { min: 1, max: 100, fallback: 20 })
    const after = String(request.get('after') ?? '')
    const page = await listDocuments(project, collection, limit, after)
    return response.json({ data: page.documents, next: page.next ?? null })
  },
})
