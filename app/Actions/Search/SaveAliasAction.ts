import { Action } from '@stacksjs/actions/runtime'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { auditSearch } from '../../Support/audit'
import { findTeamProject } from '../../Support/projects'
import { putAlias } from '../../Support/zigSearchPool'

export default new Action({
  name: 'SaveAliasAction',
  description: 'Point an alias at a collection',
  method: 'PUT',

  async handle(request) {
    const project = await findTeamProject(request, String(request.getParam('project')))
    if (project.archivedAt)
      throw new HttpError(409, 'Archived projects cannot modify aliases.')
    const collection = String(request.get('collection') ?? '').trim()
    if (!collection)
      throw new HttpError(422, 'Say which `collection` the alias is for.')
    const saved = await putAlias(project, String(request.getParam('alias')), collection)
    await auditSearch('alias.saved', project, collection, { alias: saved.alias })
    return response.json({ data: saved })
  },
})
