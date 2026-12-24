import { Job } from '@stacksjs/queue'
import { ensureTeamBilling } from '../Billing/billing'
import { billingRecipients, documentPercent, sendDocumentNotice } from '../Billing/notices'
import PoolNamespace from '../Models/PoolNamespace'
import Project from '../Models/Project'
import Team from '../Models/Team'
import { namespaceCounters } from '../Support/zigSearchPool'

export default new Job({
  name: 'SendDocumentNotice',
  description: 'Tell the people who manage billing that a project is close to its document limit, or has reached it',
  queue: 'emails',
  // Over a day: the notice is sent once, so an outage of the mail service must not lose it.
  tries: 7,
  backoff: [60, 600, 3600, 4 * 3600, 8 * 3600, 12 * 3600],
  timeout: 60,

  async handle(payload: { projectId: number }) {
    const project = await Project.find(payload.projectId)
    const namespace = project && !project.archivedAt ? await PoolNamespace.where('project_id', payload.projectId).first() : null
    if (!project || !namespace)
      return
    const team = await Team.find(Number(project.team_id))
    const counters = (await namespaceCounters()).get(String(namespace.namespace))
    const maxDocuments = Number(namespace.maxDocuments)
    const percent = counters ? documentPercent(counters.documents, maxDocuments) : null
    // Deleted some or moved to a larger plan since: there is nothing to warn about.
    if (!team || !counters || percent === null || percent < 80)
      return
    const billing = await ensureTeamBilling(Number(team.id))
    await sendDocumentNotice(await billingRecipients(Number(team.id), billing.billingEmail as string | null), {
      team: String(team.name),
      project: String(project.name),
      percent,
      documents: counters.documents,
      maxDocuments,
    })
  },
})
