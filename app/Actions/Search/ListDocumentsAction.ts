import { Action } from '@stacksjs/actions/runtime'
import { response } from '@stacksjs/router'
import { findTeamProject } from '../../Support/projects'
import { listDocuments } from '../../Support/zigSearchPool'

export default new Action({
  name: 'ListDocumentsAction',
  description: 'Browse documents in a collection',
  method: 'GET',

  async handle(request) {
    const project = await findTeamProject(request, String(request.getParam('project')))
    const collection = String(request.getParam('collection') ?? '')
    const limit = Math.max(1, Math.min(100, Number(request.get('limit') ?? 20) || 20))
    const after = String(request.get('after') ?? '')
    const page = await listDocuments(project, collection, limit, after)
    return response.json({ data: page.documents, next: page.next ?? null })
  },
})
