import { Action } from '@stacksjs/actions/runtime'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { auditSearch } from '../../Support/audit'
import { findTeamProject } from '../../Support/projects'
import { deleteCuration } from '../../Support/zigSearchPool'

export default new Action({
  name: 'DeleteCurationAction',
  description: 'Delete a curation rule',
  method: 'DELETE',

  async handle(request) {
    const project = await findTeamProject(request, String(request.getParam('project')))
    if (project.archivedAt)
      throw new HttpError(409, 'Archived projects cannot modify curations.')
    const collection = String(request.getParam('collection'))
    const deleted = await deleteCuration(project, collection, String(request.getParam('rule')))
    await auditSearch('curation.deleted', project, collection, { rule: deleted.id })
    return response.json({ data: deleted })
  },
})
