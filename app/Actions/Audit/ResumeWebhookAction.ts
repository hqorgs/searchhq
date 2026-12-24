import type { TeamAuthRequest } from '@stacksjs/auth'
import { Action } from '@stacksjs/actions/runtime'
import { response } from '@stacksjs/router'
import { resumeTeamWebhook } from '../../Audit/webhooks'
import { requireTeamId } from '../../Support/projects'

/** `POST /api/audit-log/webhooks/{webhook}/resume` */
export default new Action({
  name: 'ResumeWebhookAction',
  description: 'Switch a webhook back on that was disabled for failing',
  method: 'POST',

  async handle(request) {
    const teamId = await requireTeamId(request as unknown as TeamAuthRequest)
    await resumeTeamWebhook(teamId, String(request.getParam('webhook') ?? ''))
    return response.json({ data: { resumed: true } })
  },
})
