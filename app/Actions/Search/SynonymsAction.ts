import { Action } from '@stacksjs/actions/runtime'
import { HttpError } from '@stacksjs/error-handling'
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
    if (project.archivedAt)
      throw new HttpError(409, 'Archived projects cannot modify synonyms.')
    if (method === 'DELETE') {
      const id = String(request.getParam('rule') ?? request.get('id') ?? '').trim()
      if (!id)
        throw new HttpError(422, 'A synonym rule id is required.')
      const result = await deleteSynonym(project, collection, id)
      return response.json({ data: result })
    }

    const id = String(request.getParam('rule') ?? request.get('id') ?? '').trim()
    const root = request.get('root') ? String(request.get('root')).trim() : undefined
    const rawSyns = request.get('synonyms')
    const synonyms = Array.isArray(rawSyns)
      ? rawSyns.map(String).map(s => s.trim()).filter(Boolean)
      : String(rawSyns ?? '').split(',').map(s => s.trim()).filter(Boolean)

    if (!id)
      throw new HttpError(422, 'A synonym rule id is required.')
    if (!root && synonyms.length < 2)
      throw new HttpError(422, 'Multi-way synonym rules require at least two terms (or specify a `root` term for one-way synonyms).')

    const saved = await upsertSynonym(project, collection, { id, root, synonyms })
    return response.json({ data: saved }, 200)
  },
})
