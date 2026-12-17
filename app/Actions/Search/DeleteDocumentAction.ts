import { Action } from '@stacksjs/actions/runtime'
import { response } from '@stacksjs/router'
import { findTeamProject } from '../../Support/projects'
import { deleteDocument } from '../../Support/zigSearchPool'

export default new Action({
  name: 'DeleteDocumentAction',
  description: 'Delete a document by id from a collection',
  method: 'DELETE',

  async handle(request) {
    const project = await findTeamProject(request, String(request.getParam('project')))
    const collection = String(request.getParam('collection') ?? '')
    const docId = String(request.getParam('doc') ?? '')
    const result = await deleteDocument(project, collection, docId)
    return response.json({ data: result })
  },
})
