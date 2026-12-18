import { Action } from '@stacksjs/actions/runtime'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { findTeamProject } from '../../Support/projects'
import { deleteCollection } from '../../Support/zigSearchPool'

export default new Action({
  name: 'DeleteCollectionAction',
  description: 'Drop a search collection from a project namespace',
  method: 'DELETE',

  async handle(request) {
    const project = await findTeamProject(request, String(request.getParam('project')))
    if (project.archivedAt)
      throw new HttpError(409, 'Archived projects cannot delete collections.')
    const name = String(request.getParam('collection') ?? '')
    const result = await deleteCollection(project, name)
    return response.json({ data: result })
  },
})
