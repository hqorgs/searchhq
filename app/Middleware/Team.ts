import { resolveMembershipForUser } from '@stacksjs/auth'
import { authenticatedUser } from '@stacksjs/auth/middleware'
import TeamMember from '@stacksjs/defaults/app/Middleware/Team.ts'
import { HttpError } from '@stacksjs/error-handling'
import { Middleware } from '@stacksjs/router'
import { managementKeyOf } from '../Support/managementKeys'
import { requireTwoFactorOfMember } from '../Support/teamSecurity'

/**
 * The framework's `team` middleware, `team:owner,admin` included, and then the
 * team's own rule: when it asks for two-factor sign-in, a member without it is
 * refused with 403. A management key stands for the role its access is that of.
 */
export default new Middleware({
  name: 'team',
  priority: 3,

  async handle(request) {
    const key = managementKeyOf(request)
    if (key) {
      const allowed = String(request._middlewareParams?.team ?? '').split(',').filter(Boolean)
      if (allowed.length && !allowed.includes(key.role))
        throw new HttpError(403, 'This management key may not do that. Make one with more access in the team\'s settings.')
      return
    }
    await TeamMember.handle(request)
    const user = await authenticatedUser(request)
    const membership = user ? await resolveMembershipForUser(user.id, request) : null
    if (membership?.teamId)
      await requireTwoFactorOfMember(Number(membership.teamId), Number(user!.id))
  },
})
