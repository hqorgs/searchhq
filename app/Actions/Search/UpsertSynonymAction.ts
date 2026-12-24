import { Action } from '@stacksjs/actions/runtime'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { auditSearch } from '../../Support/audit'
import { findTeamProject } from '../../Support/projects'
import { upsertSynonym } from '../../Support/zigSearchPool'

export default new Action({
  name: 'UpsertSynonymAction',
  description: 'Create or replace a synonym rule',
  method: 'PUT',

  async handle(request) {
    const project = await findTeamProject(request, String(request.getParam('project')))
    if (project.archivedAt)
      throw new HttpError(409, 'Archived projects cannot modify synonyms.')
    const root = request.get('root') ? String(request.get('root')).trim() : undefined
    const raw = request.get('synonyms')
    const synonyms = (Array.isArray(raw) ? raw.map(String) : String(raw ?? '').split(',')).map(word => word.trim()).filter(Boolean)
    if (!root && synonyms.length < 2)
      throw new HttpError(422, 'Multi-way synonym rules require at least two terms (or specify a `root` term for one-way synonyms).')
    const saved = await upsertSynonym(project, String(request.getParam('collection')), { id: String(request.getParam('rule')), root, synonyms })
    await auditSearch('synonym.saved', project, String(request.getParam('collection')), { rule: saved.id })
    return response.json({ data: saved })
  },
})
