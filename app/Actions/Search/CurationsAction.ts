import { Action } from '@stacksjs/actions/runtime'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { findTeamProject } from '../../Support/projects'
import { deleteCuration, listCurations, upsertCuration } from '../../Support/zigSearchPool'

export default new Action({
  name: 'CurationsAction',
  description: 'List, create/update, or delete curation (pin/hide) rules for a collection',
  method: 'GET',

  async handle(request) {
    const project = await findTeamProject(request, String(request.getParam('project')))
    const collection = String(request.getParam('collection') ?? '')
    const method = String(request.method ?? 'GET').toUpperCase()

    if (method === 'GET') {
      const rules = await listCurations(project, collection)
      return response.json({ data: rules })
    }
    if (project.archivedAt)
      throw new HttpError(409, 'Archived projects cannot modify curations.')
    if (method === 'DELETE') {
      const id = String(request.getParam('rule') ?? request.get('id') ?? '').trim()
      if (!id)
        throw new HttpError(422, 'A curation rule id is required.')
      const result = await deleteCuration(project, collection, id)
      return response.json({ data: result })
    }

    const id = String(request.getParam('rule') ?? request.get('id') ?? '').trim()
    const query = String(request.get('query') ?? (request.get('rule') as any)?.query ?? '').trim()
    const match = String(request.get('match') ?? (request.get('rule') as any)?.match ?? 'exact') === 'contains' ? 'contains' : 'exact'
    const includes = Array.isArray(request.get('includes')) ? request.get('includes') : undefined
    const excludes = Array.isArray(request.get('excludes')) ? request.get('excludes') : undefined

    if (!id || !query)
      throw new HttpError(422, 'A curation rule requires both an id and a non-empty query.')

    const saved = await upsertCuration(project, collection, {
      id,
      rule: { query, match },
      includes,
      excludes,
    })
    return response.json({ data: saved }, 200)
  },
})
