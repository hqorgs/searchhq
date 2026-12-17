import { Action } from '@stacksjs/actions/runtime'
import { response } from '@stacksjs/router'
import { findTeamProject } from '../../Support/projects'
import { deleteSynonym, listSynonyms, upsertSynonym } from '../../Support/zigSearchPool'

export default new Action({
  name: 'SynonymsAction',
  description: 'List, create/update, or delete synonym rules for a collection',
  method: 'GET',

  async handle(request) {
    const project = await findTeamProject(request, String(request.getParam('project')))
    const collection = String(request.getParam('collection') ?? '')
    const method = String(request.method ?? 'GET').toUpperCase()

    if (method === 'GET') {
      const rules = await listSynonyms(project, collection)
      return response.json({ data: rules })
    }
    if (method === 'DELETE') {
      const id = String(request.getParam('rule') ?? request.get('id') ?? '')
      const result = await deleteSynonym(project, collection, id)
      return response.json({ data: result })
    }

    const id = String(request.getParam('rule') ?? request.get('id') ?? '').trim()
    const root = request.get('root') ? String(request.get('root')).trim() : undefined
    const rawSyns = request.get('synonyms')
    const synonyms = Array.isArray(rawSyns)
      ? rawSyns.map(String).map(s => s.trim()).filter(Boolean)
      : String(rawSyns ?? '').split(',').map(s => s.trim()).filter(Boolean)

    const saved = await upsertSynonym(project, collection, { id, root, synonyms })
    return response.json({ data: saved }, 200)
  },
})
