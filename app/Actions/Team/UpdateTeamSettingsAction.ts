import type { TeamAuthRequest } from '@stacksjs/auth'
import { Action } from '@stacksjs/actions/runtime'
import { authenticatedUser } from '@stacksjs/auth/middleware'
import { response } from '@stacksjs/router'
import { requireTeamId } from '../../Support/projects'
import { updateTeamSettings } from '../../Support/team-settings'

/**
 * `PATCH /api/team/settings` `{ default_project?, requires_two_factor? }`.
 * `default_project` is a project uuid of the team that is not archived, or
 * null for none. `requires_two_factor` shuts out members without two-factor
 * sign-in until they set it up. Owners and admins only (`settings.manage`); each change is
 * filed in the audit log. The team's name is the framework's
 * `PATCH /api/teams/{id}`.
 */
export default new Action({
  name: 'UpdateTeamSettingsAction',
  description: 'Change the current team\'s settings',
  method: 'PATCH',

  async handle(request) {
    const teamId = await requireTeamId(request as unknown as TeamAuthRequest)
    const user = await authenticatedUser(request as never)
    const body: Record<string, unknown> = {}
    for (const field of ['default_project', 'requires_two_factor']) {
      if (request.has(field))
        body[field] = request.get(field)
    }
    return response.json({ data: await updateTeamSettings(teamId, Number(user!.id), body) })
  },
})
