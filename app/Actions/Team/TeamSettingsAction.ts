import type { TeamAuthRequest } from '@stacksjs/auth'
import { Action } from '@stacksjs/actions/runtime'
import { resolveAuthenticatedTeamId, resolveMembershipForUser } from '@stacksjs/auth'
import { authenticatedUser } from '@stacksjs/auth/middleware'
import { response } from '@stacksjs/router'
import { roleCan } from '../../Support/team-permissions'
import { teamSettings } from '../../Support/team-settings'

/**
 * `GET /api/team/settings`: the current team's name, default project, and the
 * projects a default may be chosen from, and whether everyone needs two-factor
 * sign-in. Every member may read them; owners and admins change them, and only
 * they are told who has not set it up.
 */
export default new Action({
  name: 'TeamSettingsAction',
  description: 'The current team\'s settings',
  method: 'GET',

  async handle(request) {
    const teamId = await resolveAuthenticatedTeamId(request as unknown as TeamAuthRequest)
    if (!teamId)
      return response.error('You must belong to a team.', 403)
    const settings = await teamSettings(Number(teamId))
    if (!settings)
      return response.error('You must belong to a team.', 403)
    const user = await authenticatedUser(request as never)
    const membership = user?.id ? await resolveMembershipForUser(Number(user.id), request as never) : null
    if (!roleCan(membership?.role, 'settings.manage'))
      settings.without_two_factor = []
    return response.json({ data: settings })
  },
})
