import { Action } from '@stacksjs/actions/runtime'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { auditSearch } from '../../Support/audit'
import { findTeamProject } from '../../Support/projects'
import { deleteAlias } from '../../Support/zigSearchPool'

export default new Action({
  name: 'DeleteAliasAction',
  description: 'Delete an alias, leaving its collection',
  method: 'DELETE',

  async handle(request) {
    const project = await findTeamProject(request, String(request.getParam('project')))
    if (project.archivedAt)
      throw new HttpError(409, 'Archived projects cannot modify aliases.')
    const deleted = await deleteAlias(project, String(request.getParam('alias')))
    await auditSearch('alias.deleted', project, null, deleted)
    return response.json({ data: deleted })
  },
})
