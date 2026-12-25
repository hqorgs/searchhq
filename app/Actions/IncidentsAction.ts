import { Action } from '@stacksjs/actions/runtime'
import { response } from '@stacksjs/router'
import { publicIncidents } from '../Support/incidents'

export default new Action({
  name: 'IncidentsAction',
  description: 'The incidents that are open and those of the last 90 days, with every message about them',
  method: 'GET',

  async handle() {
    return response.json({ data: await publicIncidents() }, {
      headers: { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'public, max-age=60' },
    })
  },
})
