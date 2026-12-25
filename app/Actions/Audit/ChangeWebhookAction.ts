import type { TeamAuthRequest } from '@stacksjs/auth'
import { Action } from '@stacksjs/actions/runtime'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { changeWebhookEvents, chosenEvents } from '../../Audit/webhooks'
import { requireTeamId } from '../../Support/projects'

/** `PATCH /api/audit-log/webhooks/{webhook}` `{ events }`. */
export default new Action({
  name: 'ChangeWebhookAction',
  description: 'Choose what a webhook of the team gets',
  method: 'PATCH',

  async handle(request) {
    const teamId = await requireTeamId(request as unknown as TeamAuthRequest)
    if (!request.has('events'))
      throw new HttpError(422, 'Send the events this webhook gets.')
    return response.json({ data: await changeWebhookEvents(teamId, String(request.getParam('webhook')), chosenEvents(request.get('events') ?? [])) })
  },
})
