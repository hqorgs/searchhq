import { Action } from '@stacksjs/actions/runtime'
import { db } from '@stacksjs/database'
import { response } from '@stacksjs/router'
import { forUpdate, run } from '../../Billing/sql'
import { nameKeyInLog } from '../../Support/managementKeys'
import { findTeamProject, requireRoomForProject } from '../../Support/projects'
import { requestProjectNamespace } from '../../Support/zigSearchPool'

/**
 * Restore an archived project: it accepts changes and new keys again.
 * The keys revoked when it was archived stay revoked; a restored project gets
 * new ones, so a key that was meant to be dead never comes back.
 */
export default new Action({
  name: 'RestoreProjectAction',
  description: 'Restore an archived project of the current team',
  method: 'POST',

  async handle(request) {
    const project = await findTeamProject(request, String(request.getParam('project')))
    if (project.archivedAt) {
      // Restores of one team wait for each other, so together they cannot pass its limit.
      await db.transaction(async () => {
        run(`SELECT id FROM teams WHERE id = ?${forUpdate()}`, [Number(project.team_id)])
        await requireRoomForProject(Number(project.team_id))
        await project.update({ archivedAt: null })
      })
    }
    nameKeyInLog(Number(project.team_id))
    await requestProjectNamespace(project)
    return response.json({ data: project })
  },
})
