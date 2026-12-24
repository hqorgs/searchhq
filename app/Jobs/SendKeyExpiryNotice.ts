import { listApiKeys } from '@stacksjs/auth'
import { Job } from '@stacksjs/queue'
import { sendKeyExpiryNotice, teamPeople } from '../Billing/notices'
import Project from '../Models/Project'
import Team from '../Models/Team'
import { isKeyActive, isReplaced, projectOwner } from '../Support/apiKeys'
import { EXPIRY_NOTICE_DAYS } from '../Support/keyExpiry'

const SOON_MS = Math.max(...EXPIRY_NOTICE_DAYS) * 24 * 60 * 60 * 1000

export default new Job({
  name: 'SendKeyExpiryNotice',
  description: 'Tell the people who manage a team\'s API keys that some of a project\'s are about to expire',
  queue: 'emails',
  // Over a day: the notice is sent once, so an outage of the mail service must not lose it.
  tries: 7,
  backoff: [60, 600, 3600, 4 * 3600, 8 * 3600, 12 * 3600],
  timeout: 60,

  async handle(payload: { projectId: number, keyIds: number[] }) {
    const project = await Project.find(payload.projectId)
    const team = project && !project.archivedAt ? await Team.find(Number(project.team_id)) : null
    if (!project || !team)
      return
    // Revoked, rotated or given more time since: there is nothing to warn about.
    const keys = (await listApiKeys(projectOwner(payload.projectId)))
      .filter(key => payload.keyIds.includes(Number(key.id)) && isKeyActive(key) && !isReplaced(key) && key.expiresAt && key.expiresAt.getTime() - Date.now() <= SOON_MS)
      .sort((a, b) => a.expiresAt!.getTime() - b.expiresAt!.getTime())
    if (keys.length)
      await sendKeyExpiryNotice(await teamPeople(Number(team.id), 'keys.manage'), { team: String(team.name), project: String(project.name), projectUuid: String(project.uuid), keys: keys.map(key => ({ name: key.name, expiresAt: key.expiresAt! })) })
  },
})
