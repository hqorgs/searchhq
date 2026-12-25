import { Action } from '@stacksjs/actions/runtime'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { findTeamProject } from '../../Support/projects'
import { playgroundStats } from '../../Support/playgroundStats'
import { searchDays } from '../../Support/searchDays'
import { widgetStats } from '../../Support/widgetSearches'
import { getNamespaceUsage } from '../../Support/zigSearchPool'

const MAX_DAYS = 90

/** How many UTC days back to look, today included. */
function rangeDays(raw: unknown): number {
  if (raw === undefined || raw === null || raw === '')
    return 30
  const days = Number(raw)
  if (!Number.isInteger(days) || days < 1 || days > MAX_DAYS)
    throw new HttpError(422, `days must be a whole number from 1 to ${MAX_DAYS}.`)
  return days
}

export default new Action({
  name: 'AnalyticsAction',
  description: 'Return daily searches, pool usage, and what was searched for in the hosted widget and the playground, for a project over the last `days` days',
  method: 'GET',

  async handle(request) {
    const project = await findTeamProject(request, String(request.getParam('project')))
    const collection = String(request.get('collection') ?? '').trim()
    const days = rangeDays(request.get('days'))
    const traffic = await searchDays(Number(project.id), days)
    // The rest comes from our own database, and is there while the engine is not.
    const poolUsage = await getNamespaceUsage(project).catch(() => null)

    return response.json({
      data: {
        range: { days, from: traffic[0]!.day, to: traffic.at(-1)!.day },
        // Every search the engine served for the project, API and playground.
        traffic: { days: traffic, total: traffic.reduce((sum, day) => sum + day.searches, 0) },
        // What visitors did in the hosted widget, on pages that ask for it to be counted.
        widget: widgetStats({ projectId: Number(project.id), collection, since: traffic[0]!.day }),
        // The rest is known for playground searches only.
        ...playgroundStats({ projectId: Number(project.id), collection, since: new Date(`${traffic[0]!.day}T00:00:00Z`) }),
        poolUsage,
      },
    })
  },
})
