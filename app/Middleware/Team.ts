import { resolveMembershipForUser } from '@stacksjs/auth'
import { authenticatedUser } from '@stacksjs/auth/middleware'
import TeamMember from '@stacksjs/defaults/app/Middleware/Team.ts'
import { Middleware } from '@stacksjs/router'
import { requireTwoFactorOfMember } from '../Support/teamSecurity'

/**
 * The framework's `team` middleware, `team:owner,admin` included, and then the
 * team's own rule: when it asks for two-factor sign-in, a member without it is
 * refused with 403.
 */
export default new Middleware({
  name: 'team',
  priority: 3,

  async handle(request) {
    await TeamMember.handle(request)
    const user = await authenticatedUser(request)
    const membership = user ? await resolveMembershipForUser(user.id, request) : null
    if (membership?.teamId)
      await requireTwoFactorOfMember(Number(membership.teamId), Number(user!.id))
  },
})
