import { Action } from '@stacksjs/actions/runtime'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { auditSearch } from '../../Support/audit'
import { findTeamProject } from '../../Support/projects'
import { deleteSynonym } from '../../Support/zigSearchPool'

export default new Action({
  name: 'DeleteSynonymAction',
  description: 'Delete a synonym rule',
  method: 'DELETE',

  async handle(request) {
    const project = await findTeamProject(request, String(request.getParam('project')))
    if (project.archivedAt)
      throw new HttpError(409, 'Archived projects cannot modify synonyms.')
    const collection = String(request.getParam('collection'))
    const deleted = await deleteSynonym(project, collection, String(request.getParam('rule')))
    await auditSearch('synonym.deleted', project, collection, { rule: deleted.id })
    return response.json({ data: deleted })
  },
})
