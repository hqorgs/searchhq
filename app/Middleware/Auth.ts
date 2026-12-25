import { authenticatedUser } from '@stacksjs/auth/middleware'
import SignedIn from '@stacksjs/defaults/app/Middleware/Auth.ts'
import { Middleware } from '@stacksjs/router'
import { requireTwoFactorOfMember } from '../Support/teamSecurity'

/** The framework's own routes about one team: its people, name, ownership and end. They run no `team` middleware. */
const TEAM_ROUTE = /^\/api\/teams\/([^/]+)(?:\/([^/]+))?/
/** What a member can always do: open another team, or leave this one. */
const ALWAYS = ['switch', 'leave']

/**
 * The framework's `auth` middleware, and on its routes about a team the rule
 * app/Middleware/Team.ts has for every other: a team that asks for two-factor
 * sign-in refuses a member without it.
 */
export default new Middleware({
  name: 'Auth',
  priority: 1,

  async handle(request) {
    await SignedIn.handle(request)
    const [, team, what] = TEAM_ROUTE.exec(decodeURIComponent(new URL(request.url).pathname)) ?? []
    if (!team || ALWAYS.includes(what ?? ''))
      return
    const teamId = Number(team)
    const user = await authenticatedUser(request)
    if (Number.isSafeInteger(teamId) && user)
      await requireTwoFactorOfMember(teamId, Number(user.id))
  },
})
