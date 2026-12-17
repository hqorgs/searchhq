import { Action } from '@stacksjs/actions/runtime'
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
    if (method === 'DELETE') {
      const id = String(request.getParam('rule') ?? request.get('id') ?? '')
      const result = await deleteCuration(project, collection, id)
      return response.json({ data: result })
    }

    const id = String(request.getParam('rule') ?? request.get('id') ?? '').trim()
    const query = String(request.get('query') ?? (request.get('rule') as any)?.query ?? '').trim()
    const match = String(request.get('match') ?? (request.get('rule') as any)?.match ?? 'exact') === 'contains' ? 'contains' : 'exact'
    const includes = Array.isArray(request.get('includes')) ? request.get('includes') : undefined
    const excludes = Array.isArray(request.get('excludes')) ? request.get('excludes') : undefined

    const saved = await upsertCuration(project, collection, {
      id,
      rule: { query, match },
      includes,
      excludes,
    })
    return response.json({ data: saved }, 200)
  },
})
