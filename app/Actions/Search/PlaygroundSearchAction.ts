import type { SearchQueryInput } from '../../Support/pool/types'
import type { SearchApi } from '../../Support/zigSearchPool'
import { Action } from '@stacksjs/actions/runtime'
import { HttpError } from '@stacksjs/error-handling'
import { log } from '@stacksjs/logging'
import { response } from '@stacksjs/router'
import { recordSearchUsage, releaseSearchUsage } from '../../Billing/billing'
import { notePlaygroundSearch } from '../../Billing/usage-sync'
import SearchQueryLog from '../../Models/SearchQueryLog'
import { findTeamProject } from '../../Support/projects'
import { checkSearch, searchCollection } from '../../Support/zigSearchPool'

export default new Action({
  name: 'PlaygroundSearchAction',
  description: 'Run a lexical, vector, or hybrid search against a project collection and record analytics',
  method: 'POST',

  async handle(request) {
    const project = await findTeamProject(request, String(request.getParam('project')))
    if (project.archivedAt)
      throw new HttpError(409, 'Archived projects cannot execute searches.')
    const teamId = Number(project.team_id)
    const collection = String(request.getParam('collection') ?? '')

    const q = request.get('q') ?? ''
    if (typeof q !== 'string')
      throw new HttpError(422, 'q must be text.')
    const rawFields = request.get('fields')
    const fields = Array.isArray(rawFields) ? rawFields.map(String) : undefined
    const filter = request.get('filter') ? String(request.get('filter')) : undefined
    const sort = request.get('sort') ? String(request.get('sort')) : undefined
    const rawFacets = request.get('facets')
    const facets = Array.isArray(rawFacets) ? rawFacets.map(String) : undefined
    // JSON's null means the same as leaving the field out.
    const rawLimit = Number(request.get('limit') ?? 20)
    const rawOffset = Number(request.get('offset') ?? 0)
    const rawTypos = Number(request.get('typos') ?? Number.NaN)
    const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(100, Math.floor(rawLimit))) : 20
    const offset = Number.isFinite(rawOffset) ? Math.max(0, Math.floor(rawOffset)) : 0
    const typos = Number.isFinite(rawTypos) ? Math.max(0, Math.min(2, Math.floor(rawTypos))) : undefined
    // checkSearch below refuses a vector or hybrid object of the wrong shape.
    const rawVector = request.get('vector')
    const vector = rawVector && typeof rawVector === 'object' ? rawVector as SearchQueryInput['vector'] : undefined
    const rawHybrid = request.get('hybrid')
    const hybrid = rawHybrid && typeof rawHybrid === 'object' ? rawHybrid as SearchQueryInput['hybrid'] : undefined

    const mode = hybrid ? 'hybrid' : vector ? 'vector' : 'lexical'
    const api: SearchApi = request.get('api') === 'typesense' ? 'typesense' : 'native'
    const search = { api, q, fields, filter, sort, facets, limit, offset, typos, vector, hybrid }
    checkSearch(search)

    // Counted before it runs, so a team at its limit or spend cap runs nothing,
    // and given back if the search fails.
    const quota = await recordSearchUsage(teamId, 1)
    if (!quota.allowed)
      throw new HttpError(402, quota.reason || 'Search quota exceeded.')

    let result: Awaited<ReturnType<typeof searchCollection>>
    try {
      result = await searchCollection(project, collection, search)
    }
    catch (error) {
      // The engine counts only what it answered, so the usage sync has nothing to leave out.
      await releaseSearchUsage(teamId, 1)
      throw error
    }
    // The engine counts it too; the usage sync must not bill it again.
    await notePlaygroundSearch(Number(project.id), 1)

    // The next page of a search is not another search somebody made.
    if (offset > 0)
      return response.json({ data: result })
    // Served and billed by now: losing a line of analytics must not fail it.
    try {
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
    }
    catch (error) {
      log.error(`[analytics] could not record a search of project ${String(project.id)}`, error)
    }

    return response.json({ data: result })
  },
})
