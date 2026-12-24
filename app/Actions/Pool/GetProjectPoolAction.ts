import { Action } from '@stacksjs/actions/runtime'
import { response } from '@stacksjs/router'
import { findTeamProject } from '../../Support/projects'
import { isoTime } from '../../Support/time'
import { ensureProjectNamespace, getNamespaceUsage, poolMode, requestProjectNamespace } from '../../Support/zigSearchPool'

export default new Action({
  name: 'GetProjectPoolAction',
  description: 'Return shared-pool namespace quotas and live usage counters for a project',
  method: 'GET',

  async handle(request) {
    const project = await findTeamProject(request, String(request.getParam('project')))
    const mode = poolMode()
    // With no engine there is nothing to count, but the plan's quotas still apply.
    const record = mode === 'unavailable' ? await requestProjectNamespace(project) : await ensureProjectNamespace(project)
    const usage = mode === 'unavailable' ? null : await getNamespaceUsage(project)

    return response.json({
      data: {
        namespace: record.namespace,
        tier: record.planTier,
        status: record.status,
        // Whether a live engine serves the project. Never its address: that is
        // the internal pool URL, and customers reach search through this API.
        mode: mode === 'memory' ? 'in-process' : mode,
        quotas: {
          maxCollections: usage?.max_collections ?? record.maxCollections,
          maxDocuments: usage?.max_documents ?? record.maxDocuments,
          searchesPerSecond: usage?.searches_per_second ?? record.searchesPerSecond,
        },
        counts: {
          collections: usage?.collections ?? 0,
          documents: usage?.documents ?? 0,
        },
        usage: usage?.usage ?? null,
        lastSyncedAt: isoTime(record.lastSyncedAt),
      },
    })
  },
})
