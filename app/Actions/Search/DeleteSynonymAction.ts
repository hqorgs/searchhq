import { Action } from '@stacksjs/actions/runtime'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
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
    return response.json({ data: await deleteSynonym(project, String(request.getParam('collection')), String(request.getParam('rule'))) })
  },
})
