import { Action } from '@stacksjs/actions/runtime'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { auditSearch } from '../../Support/audit'
import { findTeamProject } from '../../Support/projects'
import { deleteStopwords } from '../../Support/zigSearchPool'

export default new Action({
  name: 'DeleteStopwordsAction',
  description: 'Delete a stopword set',
  method: 'DELETE',

  async handle(request) {
    const project = await findTeamProject(request, String(request.getParam('project')))
    if (project.archivedAt)
      throw new HttpError(409, 'Archived projects cannot modify stopwords.')
    const deleted = await deleteStopwords(project, String(request.getParam('set')))
    await auditSearch('stopwords.deleted', project, null, { set: deleted.id })
    return response.json({ data: deleted })
  },
})
