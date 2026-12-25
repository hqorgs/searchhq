import { Action } from '@stacksjs/actions/runtime'
import { response } from '@stacksjs/router'
import { managementKeys } from '../../Support/managementKeys'
import { requireTeamId } from '../../Support/projects'

export default new Action({
  name: 'ListManagementKeysAction',
  description: 'The management keys of the current team that still work',
  method: 'GET',

  async handle(request) {
    return response.json({ data: await managementKeys(await requireTeamId(request)) })
  },
})
