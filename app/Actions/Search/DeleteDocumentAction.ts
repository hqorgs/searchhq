import { Action } from '@stacksjs/actions/runtime'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { auditSearch } from '../../Support/audit'
import { findTeamProject } from '../../Support/projects'
import { deleteDocument } from '../../Support/zigSearchPool'

export default new Action({
  name: 'DeleteDocumentAction',
  description: 'Delete a document by id from a collection',
  method: 'DELETE',

  async handle(request) {
    const project = await findTeamProject(request, String(request.getParam('project')))
    if (project.archivedAt)
      throw new HttpError(409, 'Archived projects cannot delete documents.')
    const collection = String(request.getParam('collection') ?? '')
    const docId = String(request.getParam('doc') ?? '')
    const result = await deleteDocument(project, collection, docId)
    await auditSearch('document.deleted', project, collection, { document: docId.slice(0, 200) })
    return response.json({ data: result })
  },
})
