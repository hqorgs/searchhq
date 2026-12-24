import { Action } from '@stacksjs/actions/runtime'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { auditSearch } from '../../Support/audit'
import { findTeamProject } from '../../Support/projects'
import { upsertCuration } from '../../Support/zigSearchPool'

export default new Action({
  name: 'UpsertCurationAction',
  description: 'Create or replace a rule that pins or hides documents for a query',
  method: 'PUT',

  async handle(request) {
    const project = await findTeamProject(request, String(request.getParam('project')))
    if (project.archivedAt)
      throw new HttpError(409, 'Archived projects cannot modify curations.')
    const rule = request.get('rule') as { query?: unknown, match?: unknown } | undefined
    const query = String(request.get('query') ?? rule?.query ?? '').trim()
    const match = (request.get('match') ?? rule?.match) === 'contains' ? 'contains' : 'exact'
    if (!query)
      throw new HttpError(422, 'A curation rule needs a query.')
    const saved = await upsertCuration(project, String(request.getParam('collection')), {
      id: String(request.getParam('rule')),
      rule: { query, match },
      includes: Array.isArray(request.get('includes')) ? request.get('includes') : undefined,
      excludes: Array.isArray(request.get('excludes')) ? request.get('excludes') : undefined,
    })
    await auditSearch('curation.saved', project, String(request.getParam('collection')), { rule: saved.id })
    return response.json({ data: saved })
  },
})
