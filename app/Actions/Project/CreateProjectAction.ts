import { Action } from '@stacksjs/actions/runtime'
import { response } from '@stacksjs/router'
import { schema } from '@stacksjs/validation/runtime'
import Project from '../../Models/Project'
import { givenName } from '../../Support/input'
import { nameKeyInLog } from '../../Support/managementKeys'
import { requireRoomForProject, requireTeamId, uniqueSlug, withUniqueSlug } from '../../Support/projects'
import { offerDefaultProject } from '../../Support/team-settings'
import { requestProjectNamespace } from '../../Support/zigSearchPool'

export default new Action({
  name: 'CreateProjectAction',
  description: 'Create a project in the current team',
  method: 'POST',

  validations: {
    name: {
      rule: schema.string().required().min(1).max(100),
      message: 'A project name of 1 to 100 characters is required.',
    },
  },

  async handle(request) {
    const teamId = await requireTeamId(request)
    const name = givenName(request.get('name'), 'A project name of 1 to 100 characters is required.')
    await requireRoomForProject(teamId)
    const project = await withUniqueSlug(() => uniqueSlug(teamId, name), slug => Project.create({ name, slug, team_id: teamId }))
    await requireRoomForProject(teamId, Number(project.id))
    await offerDefaultProject(teamId, Number(project.id))
    nameKeyInLog(teamId)
    const pool = await requestProjectNamespace(project)
    return response.json({ data: project, pool: { namespace: pool.namespace, tier: pool.planTier, status: pool.status } }, 201)
  },
})
