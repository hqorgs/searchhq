import type { TeamAuthRequest } from '@stacksjs/auth'
import { Action } from '@stacksjs/actions/runtime'
import { response } from '@stacksjs/router'
import { requireTeamId } from '../../Support/projects'
import { updateTeamSettings } from '../../Support/team-settings'

/**
 * `PATCH /api/team/settings` `{ default_project? }`.
 * `default_project` is a project uuid of the team that is not archived, or
 * null for none. Owners and admins only (`settings.manage`); each change is
 * filed in the audit log. The team's name is the framework's
 * `PATCH /api/teams/{id}`.
 */
export default new Action({
  name: 'UpdateTeamSettingsAction',
  description: 'Change the current team\'s settings',
  method: 'PATCH',

  async handle(request) {
    const teamId = await requireTeamId(request as unknown as TeamAuthRequest)
    const body: Record<string, unknown> = {}
    for (const field of ['default_project']) {
      if (request.has(field))
        body[field] = request.get(field)
    }
    return response.json({ data: await updateTeamSettings(teamId, body) })
  },
})
