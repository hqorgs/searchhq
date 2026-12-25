import { Action } from '@stacksjs/actions/runtime'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { auditSearch } from '../../Support/audit'
import { findTeamProject } from '../../Support/projects'
import { deleteDocumentsWhere } from '../../Support/zigSearchPool'

export default new Action({
  name: 'DeleteDocumentsAction',
  description: 'Delete every document of a collection that a filter matches',
  method: 'DELETE',

  async handle(request) {
    const project = await findTeamProject(request, String(request.getParam('project')))
    if (project.archivedAt)
      throw new HttpError(409, 'Archived projects cannot delete documents.')
    const collection = String(request.getParam('collection'))
    const result = await deleteDocumentsWhere(project, collection, String(request.get('filter') ?? ''))
    // How many, and not the filter: it can hold what the documents do.
    await auditSearch('documents.deleted', project, collection, { documents: result.deleted })
    return response.json({ data: result })
  },
})
