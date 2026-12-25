import { Action } from '@stacksjs/actions/runtime'
import { resolveMembershipForUser } from '@stacksjs/auth'
import { authenticatedUser } from '@stacksjs/auth/middleware'
import { response } from '@stacksjs/router'
import { ensureDefaultProject } from '../../Listeners/Projects/CreateDefaultProject'
import { giveTeamToStranded } from '../../Support/erase'
import { teamContext } from '../../Support/team-context'

/**
 * `GET /api/team`: the signed-in member's current team, their role, what it
 * may do, and their other teams. Every dashboard page reads it to show
 * only the controls the role holds and to fill the team switcher.
 */
export default new Action({
  name: 'TeamContextAction',
  description: 'The signed-in member\'s current team and role',
  method: 'GET',

  async handle(request) {
    const user = await authenticatedUser(request as never)
    if (!user?.id)
      return response.json({ message: 'Unauthorized' }, { status: 401 })
    const userId = Number(user.id)
    let membership = await resolveMembershipForUser(userId, request as never)
    if (!membership) {
      // Accounts provisioned outside self-registration (e.g. `buddy seed:admins`)
      // do not go through the sign-up transaction; give them their personal team
      // and default project on first dashboard load so they are never stranded.
      await giveTeamToStranded([userId])
      await ensureDefaultProject(userId)
      membership = await resolveMembershipForUser(userId, request as never)
    }
    if (!membership)
      return response.error('You must belong to a team.', 403)
    const context = await teamContext(userId, membership.teamId, String(membership.role ?? 'viewer'))
    if (!context)
      return response.error('You must belong to a team.', 403)
    return response.json({ data: context })
  },
})
