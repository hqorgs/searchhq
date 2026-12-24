import { Action } from '@stacksjs/actions/runtime'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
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
    return response.json({ data: await deleteCuration(project, String(request.getParam('collection')), String(request.getParam('rule'))) })
  },
})
