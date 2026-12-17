import { Action } from '@stacksjs/actions/runtime'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { recordSearchUsage } from '../../Billing/billing'
import SearchQueryLog from '../../Models/SearchQueryLog'
import { findTeamProject } from '../../Support/projects'
import { searchCollection } from '../../Support/zigSearchPool'

export default new Action({
  name: 'PlaygroundSearchAction',
  description: 'Run a lexical, vector, or hybrid search against a project collection and record analytics',
  method: 'POST',

  async handle(request) {
    const project = await findTeamProject(request, String(request.getParam('project')))
    const teamId = Number(project.team_id)
    const collection = String(request.getParam('collection') ?? '')

    const quota = await recordSearchUsage(teamId, 1)
    if (!quota.allowed)
      throw new HttpError(429, quota.reason || 'Search quota exceeded.')

    const q = String(request.get('q') ?? '')
    const fields = Array.isArray(request.get('fields')) ? request.get('fields').map(String) : undefined
    const filter = request.get('filter') ? String(request.get('filter')) : undefined
    const sort = request.get('sort') ? String(request.get('sort')) : undefined
    const facets = Array.isArray(request.get('facets')) ? request.get('facets').map(String) : undefined
    const limit = request.get('limit') !== undefined ? Number(request.get('limit')) : 20
    const offset = request.get('offset') !== undefined ? Number(request.get('offset')) : 0
    const typos = request.get('typos') !== undefined ? Number(request.get('typos')) : undefined
    const vector = request.get('vector') && typeof request.get('vector') === 'object' ? request.get('vector') : undefined
    const hybrid = request.get('hybrid') && typeof request.get('hybrid') === 'object' ? request.get('hybrid') : undefined

    const mode = hybrid ? 'hybrid' : vector ? 'vector' : 'lexical'
    const result = await searchCollection(project, collection, { q, fields, filter, sort, facets, limit, offset, typos, vector, hybrid })

    await SearchQueryLog.create({
      team_id: teamId,
      project_id: Number(project.id),
      collection,
      query: q.slice(0, 500),
      mode,
      hitCount: result.found,
      latencyMs: Math.round(result.took_ms),
      statusCode: 200,
    })

    return response.json({ data: result })
  },
})
