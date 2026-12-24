import { Action } from '@stacksjs/actions/runtime'
import { response } from '@stacksjs/router'
import Project from '../../Models/Project'
import { activeKeysByProject } from '../../Support/apiKeys'
import { requireTeamId } from '../../Support/projects'

/** List the current team's projects, newest first, each with how many active keys of each type it has. Pass `?archived=1` to include archived projects. */
export default new Action({
  name: 'ListProjectsAction',
  description: 'List projects of the current team',
  method: 'GET',

  async handle(request) {
    const teamId = await requireTeamId(request as never)
    const includeArchived = ['1', 'true', 'yes'].includes(String(request.get('archived') ?? '').toLowerCase())
    const query = Project.where('team_id', teamId)
    const projects = await (includeArchived ? query : query.whereNull('archived_at')).orderByDesc('id').get()
    const keys = activeKeysByProject(teamId)
    return response.json({ data: projects.map(project => ({ ...project.toJSON(), keys: keys.get(Number(project.id)) ?? { admin: 0, search: 0, scoped: 0 } })) })
  },
})
