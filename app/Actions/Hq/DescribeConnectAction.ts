import { Action } from '@stacksjs/actions/runtime'
import { hq } from '../../Hq/service'

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  })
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
