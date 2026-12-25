import { Action } from '@stacksjs/actions/runtime'
import { HttpError } from '@stacksjs/error-handling'
import { job } from '@stacksjs/queue'
import { response } from '@stacksjs/router'
import { auditSearch } from '../../Support/audit'
import { findTeamProject } from '../../Support/projects'
import { startCopy } from '../../Support/zigSearchPool'

export default new Action({
  name: 'CopyCollectionAction',
  description: 'Copy a collection, with its rules and documents, in the same project or another of the team',
  method: 'POST',

  async handle(request) {
    const project = await findTeamProject(request, String(request.getParam('project')))
    if (project.archivedAt)
      throw new HttpError(409, 'Archived projects cannot copy collections.')
    const collection = String(request.getParam('collection'))
    const name = String(request.get('name') ?? '').trim()
    const target = request.get('to_project') ? await findTeamProject(request, String(request.get('to_project'))) : project
    if (target.archivedAt)
      throw new HttpError(409, 'Archived projects cannot create collections.')
    const copy = await startCopy(project, collection, target, name)
    await auditSearch('collection.copied', target, name, { from: collection, from_project: project.uuid })
    // The documents follow: a large collection takes longer than a request may.
    await job('CopyCollection', { fromProjectId: Number(project.id), collection, toProjectId: Number(target.id), target: name }).dispatch()
    return response.json({ data: { ...copy, project: target.uuid } }, 202)
  },
})
