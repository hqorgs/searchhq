import { Job } from '@stacksjs/queue'
import { sendWebhookNotice, teamPeople } from '../Billing/notices'
import Team from '../Models/Team'

export default new Job({
  name: 'SendWebhookNotice',
  description: 'Tell the people who manage a team that one of its audit webhooks was switched off',
  queue: 'emails',
  // Over a day: the notice is sent once, so an outage of the mail service must not lose it.
  tries: 7,
  backoff: [60, 600, 3600, 4 * 3600, 8 * 3600, 12 * 3600],
  timeout: 60,

  async handle(payload: { teamId: number, host: string }) {
    const team = await Team.find(payload.teamId)
    if (team)
      await sendWebhookNotice(await teamPeople(payload.teamId, 'settings.manage'), { team: String(team.name), host: payload.host })
  },
})
