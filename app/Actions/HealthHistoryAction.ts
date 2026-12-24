import { Action } from '@stacksjs/actions/runtime'
import { response } from '@stacksjs/router'
import { healthHistory } from '../Support/serviceHealth'

/** Ninety days are read for each answer, and nothing in front of the API keeps one. */
const KEEP_MS = 30_000
let latest: { at: number, history: ReturnType<typeof healthHistory> } | null = null

export function resetHealthHistory(): void {
  latest = null
}

function currentHistory(): ReturnType<typeof healthHistory> {
  if (!latest || Date.now() - latest.at > KEEP_MS) {
    const asked = { at: Date.now(), history: healthHistory() }
    // A failure is not kept.
    asked.history.catch(() => {
      if (latest === asked)
        latest = null
    })
    latest = asked
  }
  return latest.history
}

export default new Action({
  name: 'HealthHistoryAction',
  description: 'How many of the checks made every minute passed, for each service and day of the last 90',
  method: 'GET',

  async handle() {
    return response.json({ data: await currentHistory() }, {
      headers: { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'public, max-age=60' },
    })
  },
})
