import { Action } from '@stacksjs/actions/runtime'
import { response } from '@stacksjs/router'
import { hq } from '../../Hq/service'

function json(data: unknown, status: 200 | 401 | 404 | 422 | 429 = 200) {
  return response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
}

export default new Action({
  name: 'DescribeConnectAction',
  description: 'Describe a pending HQ connect code for the approve page',
  method: 'GET',
  apiResponse: false,

  async handle(request) {
    const described = await hq.describeConnect(String(request.getParam?.('code') ?? request.params?.code ?? ''))
    return described ? json({ app: described.app }) : json({ error: 'This connection request is no longer valid.' }, 404)
  },
})
