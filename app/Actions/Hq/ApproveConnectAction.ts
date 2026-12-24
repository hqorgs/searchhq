import type { ResponseStatus } from '@stacksjs/bun-router'
import { Action } from '@stacksjs/actions/runtime'
import { authenticatedUser } from '@stacksjs/auth/middleware'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { hq } from '../../Hq/service'
import { requireTeamId } from '../../Support/projects'

function json(data: unknown, status: ResponseStatus = 200) {
  return response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
}

/**
 * Approve a pending `buddy hq:connect searchhq` for the signed-in member's
 * current team, once they have typed the confirmation code their terminal
 * shows. The route (routes/hq.ts) admits only verified members whose role
 * holds `keys.manage`, and keeps CSRF protection: approving mints keys.
 */
export default new Action({
  name: 'ApproveConnectAction',
  description: 'Approve a pending HQ connect request after confirming the terminal code',
  method: 'POST',
  apiResponse: false,

  async handle(request) {
    const user = await authenticatedUser(request)
    if (!user?.id)
      return json({ error: 'Sign in to approve this connection.' }, 401)

    try {
      const teamId = await requireTeamId(request)
      const code = String(request.getParam?.('code') ?? request.params?.code ?? '')
      const result = await hq.approveConnect(code, { id: user.id, teamId }, (request.jsonBody as { confirm?: unknown } | undefined)?.confirm)
      if (result.ok)
        return json({ ok: true, project: result.project })
      if (result.reason === 'confirmation_mismatch')
        return json({ error: 'That code does not match. Enter the confirmation code your terminal is showing.', reason: result.reason }, 422)
      if (result.reason === 'too_many_attempts')
        return json({ error: 'Too many failed confirmation attempts. Run the command again.', reason: result.reason }, 429)
      if (result.reason === 'already_approved')
        return json({ error: 'This connection was already approved.', reason: result.reason }, 409)
      return json({ error: 'This connection request has expired. Run the command again.', reason: result.reason }, 410)
    }
    catch (error) {
      // A refusal from provisioning (the project is full of keys, or the
      // member has no team) leaves the code pending, so it can be retried.
      if (error instanceof HttpError)
        return json({ error: error.message }, error.status as ResponseStatus)
      throw error
    }
  },
})
