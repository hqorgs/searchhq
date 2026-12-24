import { Action } from '@stacksjs/actions/runtime'
import { listApiKeys } from '@stacksjs/auth'
import { response } from '@stacksjs/router'
import { syncNamespaceUsage } from '../../Billing/usage-sync'
import PoolNamespace from '../../Models/PoolNamespace'
import { projectOwner } from '../../Support/apiKeys'
import { auditKey } from '../../Support/audit'
import { revokeProjectKey } from '../../Support/projectKeys'
import { findTeamProject } from '../../Support/projects'
import { clearDefaultProject } from '../../Support/team-settings'
import { suspendProjectNamespace } from '../../Support/zigSearchPool'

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
    await clearDefaultProject(Number(project.team_id), Number(project.id))
    // Customer keys go first: if an engine call fails, archiving again retries
    // the rest, and until then ReconcileEngineKeys drops what was revoked here.
    for (const key of await listApiKeys(projectOwner(project.id as number))) {
      if (!key.revokedAt) {
        try {
          await revokeProjectKey(key)
        }
        finally {
          await auditKey('revoked', project, key, { properties: { reason: 'project_archived' } })
        }
      }
    }
    // The usage sync skips suspended namespaces, so bill what is left first.
    const namespace = await PoolNamespace.where('project_id', Number(project.id)).where('status', 'provisioned').first()
    if (namespace)
      await syncNamespaceUsage(namespace)
    await suspendProjectNamespace(project)
    return response.json({ data: project })
  },
})
