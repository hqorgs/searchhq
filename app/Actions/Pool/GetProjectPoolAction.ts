import { Action } from '@stacksjs/actions/runtime'
import { response } from '@stacksjs/router'
import { findTeamProject } from '../../Support/projects'
import { ensureProjectNamespace, getNamespaceUsage, getPoolRuntime } from '../../Support/zigSearchPool'

export default new Action({
  name: 'GetProjectPoolAction',
  description: 'Return shared-pool namespace quotas and live usage counters for a project',
  method: 'GET',

  async handle(request) {
    const project = await findTeamProject(request, String(request.getParam('project')))
    const record = await ensureProjectNamespace(project)
    const usage = await getNamespaceUsage(project)
    const runtime = getPoolRuntime()

    return response.json({
      data: {
        namespace: record.namespace,
        tier: record.planTier,
        status: record.status,
        // Whether a live engine serves the project. Never its address: that is
        // the internal pool URL, and customers reach search through this API.
        mode: runtime.url ? 'live' : 'in-process',
        quotas: {
          maxCollections: usage.max_collections,
          maxDocuments: usage.max_documents,
          searchesPerSecond: usage.searches_per_second,
        },
        counts: {
          collections: usage.collections,
          documents: usage.documents,
        },
        usage: usage.usage,
        lastSyncedAt: record.lastSyncedAt ?? null,
      },
    })
  },
})
