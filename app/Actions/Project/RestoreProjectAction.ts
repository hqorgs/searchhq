import { Action } from '@stacksjs/actions/runtime'
import { response } from '@stacksjs/router'
import { findTeamProject } from '../../Support/projects'
import { provisionProjectNamespace } from '../../Support/zigSearchPool'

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
    if (project.archivedAt)
      await project.update({ archivedAt: null })
    await provisionProjectNamespace(project)
    return response.json({ data: project })
  },
})
