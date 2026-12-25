import { Action } from '@stacksjs/actions/runtime'
import { listApiKeys, revokeApiKey } from '@stacksjs/auth'
import { log } from '@stacksjs/logging'
import { response } from '@stacksjs/router'
import { syncNamespaceUsage } from '../../Billing/usage-sync'
import PoolNamespace from '../../Models/PoolNamespace'
import { projectOwner } from '../../Support/apiKeys'
import { auditKey } from '../../Support/audit'
import { nameKeyInLog } from '../../Support/managementKeys'
import { revokeProjectKey } from '../../Support/projectKeys'
import { findTeamProject } from '../../Support/projects'
import { clearDefaultProject } from '../../Support/team-settings'
import { engineStartedAt, namespaceCounters, suspendProjectNamespace } from '../../Support/zigSearchPool'

/**
 * Archive a project: the row stays; the project stops accepting changes, and
 * both its API keys and its engine admin key are revoked. A project that was
 * the team's default stops being it.
 */
export default new Action({
  name: 'ArchiveProjectAction',
  description: 'Archive a project of the current team',
  method: 'POST',

  async handle(request) {
    const project = await findTeamProject(request, String(request.getParam('project')))
    if (!project.archivedAt)
      await project.update({ archivedAt: new Date().toISOString() })
    nameKeyInLog(Number(project.team_id))
    await clearDefaultProject(Number(project.team_id), Number(project.id))
    // Every key is revoked here before the engine is asked for anything. What
    // it cannot be told now, ReconcileEngineKeys and ProvisionPendingNamespaces
    // tell it once it answers: both go by the project being archived.
    const keys = (await listApiKeys(projectOwner(Number(project.id)))).filter(key => !key.revokedAt)
    for (const key of keys) {
      await revokeApiKey(key.id)
      await auditKey('revoked', project, key, { properties: { reason: 'project_archived' } })
    }
    try {
      for (const key of keys)
        await revokeProjectKey(key)
      // The usage sync skips suspended namespaces, so bill what is left first.
      const namespace = await PoolNamespace.where('project_id', Number(project.id)).where('status', 'provisioned').first()
      const counters = namespace ? (await namespaceCounters()).get(String(namespace.namespace)) : undefined
      if (namespace && counters)
        await syncNamespaceUsage(namespace, counters, await engineStartedAt())
      await suspendProjectNamespace(project)
    }
    catch (error) {
      log.error(`[projects] ${String(project.uuid)} is archived; the engine will be told when it answers`, error)
    }
    return response.json({ data: project })
  },
})
