import { Action } from '@stacksjs/actions/runtime'
import { response } from '@stacksjs/router'

/** What SearchHQ offers as an HQ service, for clients deciding what to call. Public and static. */
export default new Action({
  name: 'SummaryAction',
  description: 'Describe SearchHQ\'s HQ service capabilities',
  method: 'GET',

  async handle() {
    return response.json({
      service: 'searchhq',
      status: 'ok',
      capabilities: ['collections', 'synonyms', 'curations', 'infrahq-addon', 'cli-connect', 'indexes-sync', 'usage'],
    })
  },
})
