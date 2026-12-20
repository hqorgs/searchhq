import { Action } from '@stacksjs/actions/runtime'
import { hq } from '../../Hq/service'

export default new Action({
  name: 'StartConnectAction',
  description: 'Issue a CLI connect code and confirmation code',
  method: 'POST',
  apiResponse: false,

  async handle(request) {
    return hq.startConnect(request as never)
  },
})
