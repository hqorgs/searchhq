import { Action } from '@stacksjs/actions/runtime'
import { db } from '@stacksjs/database'
import { HttpError } from '@stacksjs/error-handling'
import { logActivity } from '@stacksjs/orm'
import { response } from '@stacksjs/router'
import { eraseProject, purgeNamespaces } from '../../Support/erase'
import { keyCauser } from '../../Support/managementKeys'
import { findTeamProject } from '../../Support/projects'

/**
 * Delete an archived project for good: its documents, keys and statistics.
 * Archiving comes first, so its keys have stopped and its searches are billed.
 * `{ name }` is the project's name, typed to confirm.
 */
export default new Action({
  name: 'DeleteProjectAction',
  description: 'Delete an archived project of the current team for good',
  method: 'DELETE',

  async handle(request) {
    const project = await findTeamProject(request, String(request.getParam('project')))
    const { id, name, uuid } = project
    const teamId = Number(project.team_id)
    if (!project.archivedAt)
      throw new HttpError(409, 'Archive this project before deleting it.')
    if (String(request.get('name') ?? '').trim() !== String(name).trim())
      return response.json({ message: 'Type the project\'s name to confirm.', errors: { name: ['Type the project\'s name to confirm.'] } }, 422)

    await db.transaction(async () => await eraseProject(Number(id)))
    await logActivity({
      causer: keyCauser(),
      type: 'project.deleted',
      description: `Deleted the project ${name} and everything in it`,
      subject: { type: 'Project', id: Number(id) },
      teamId,
      properties: { name, uuid },
    })
    await purgeNamespaces()
    return response.json({ deleted: true })
  },
})
