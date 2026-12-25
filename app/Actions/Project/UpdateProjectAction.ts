import { Action } from '@stacksjs/actions/runtime'
import { response } from '@stacksjs/router'
import { schema } from '@stacksjs/validation/runtime'
import { givenName } from '../../Support/input'
import { nameKeyInLog } from '../../Support/managementKeys'
import { findTeamProject, uniqueSlug, withUniqueSlug } from '../../Support/projects'

/** Rename a project; its slug follows the name. Its keys are unchanged. */
export default new Action({
  name: 'UpdateProjectAction',
  description: 'Rename a project of the current team',
  method: 'PATCH',

  validations: {
    name: {
      rule: schema.string().required().min(1).max(100),
      message: 'A project name of 1 to 100 characters is required.',
    },
  },

  async handle(request) {
    const project = await findTeamProject(request, String(request.getParam('project')))
    if (project.archivedAt)
      return response.error('An archived project cannot be changed.', 409)
    const name = givenName(request.get('name'), 'A project name of 1 to 100 characters is required.')
    await withUniqueSlug(() => uniqueSlug(project.team_id, name, project.id), slug => project.update({ name, slug }))
    nameKeyInLog(Number(project.team_id))
    return response.json({ data: project })
  },
})
