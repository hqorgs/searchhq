import { Action } from '@stacksjs/actions/runtime'
import { listApiKeys, revokeApiKey } from '@stacksjs/auth'
import { response } from '@stacksjs/router'
import { projectOwner } from '../../Support/apiKeys'
import { auditKey } from '../../Support/audit'
import { findTeamProject } from '../../Support/projects'
import { clearDefaultProject } from '../../Support/team-settings'
import { suspendProjectNamespace } from '../../Support/zigSearchPool'

/**
 * Archive a project: the row stays; the project stops accepting changes and
 * its API keys are revoked. A project that was the team's default stops
 * being it.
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
    await suspendProjectNamespace(project)
    for (const key of await listApiKeys(projectOwner(project.id as number))) {
      if (!key.revokedAt) {
        await revokeApiKey(key.id)
        await auditKey('revoked', project, key, { properties: { reason: 'project_archived' } })
      }
    }
    return response.json({ data: project })
  },
})
