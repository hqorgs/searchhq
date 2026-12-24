import { Action } from '@stacksjs/actions/runtime'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { findTeamProject } from '../../Support/projects'
import { isoTime } from '../../Support/time'
import { provisionProjectNamespace } from '../../Support/zigSearchPool'

export default new Action({
  name: 'SyncProjectPoolAction',
  description: 'Re-sync a project namespace and its plan quotas to the shared zig-search pool',
  method: 'POST',

  async handle(request) {
    const project = await findTeamProject(request, String(request.getParam('project')))
    if (project.archivedAt)
      throw new HttpError(409, 'Archived projects cannot be synced to the pool.')
    const record = await provisionProjectNamespace(project)
    return response.json({
      data: {
        namespace: record.namespace,
        tier: record.planTier,
        status: record.status,
        quotas: {
          maxCollections: record.maxCollections,
          maxDocuments: record.maxDocuments,
          searchesPerSecond: record.searchesPerSecond,
        },
        lastSyncedAt: isoTime(record.lastSyncedAt),
      },
    })
  },
})
