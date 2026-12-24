import { Action } from '@stacksjs/actions/runtime'
import { response } from '@stacksjs/router'
import { healthHistory } from '../Support/serviceHealth'

export default new Action({
  name: 'HealthHistoryAction',
  description: 'How many of the checks made every minute passed, for each service and day of the last 90',
  method: 'GET',

  async handle() {
    return response.json({ data: await healthHistory() }, {
      headers: { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'public, max-age=60' },
    })
  },
})
