import type { TeamAuthRequest } from '@stacksjs/auth'
import { Action } from '@stacksjs/actions/runtime'
import { response } from '@stacksjs/router'
import { addTeamWebhook } from '../../Audit/webhooks'
import { requireTeamId } from '../../Support/projects'

/** `POST /api/audit-log/webhooks` `{ url }`. The signing secret is in this answer only. */
export default new Action({
  name: 'AddWebhookAction',
  description: 'Send the team\'s audit entries to an address',
  method: 'POST',

  async handle(request) {
    const teamId = await requireTeamId(request as unknown as TeamAuthRequest)
    const url = String(request.get('url') ?? '').trim()
    return response.json({ data: await addTeamWebhook(teamId, url) }, { status: 201, headers: { 'Cache-Control': 'private, no-store' } })
  },
})
