import { Job } from '@stacksjs/queue'
import { sendWebhookNotice, teamPeople } from '../Billing/notices'
import Team from '../Models/Team'

export default new Job({
  name: 'SendWebhookNotice',
  description: 'Tell the people who manage a team that one of its audit webhooks was switched off',
  queue: 'emails',
  tries: 3,
  backoff: 60,
  timeout: 60,

  async handle(payload: { teamId: number, host: string }) {
    const team = await Team.find(payload.teamId)
    if (team)
      await sendWebhookNotice(await teamPeople(payload.teamId, 'settings.manage'), { team: String(team.name), host: payload.host })
  },
})
