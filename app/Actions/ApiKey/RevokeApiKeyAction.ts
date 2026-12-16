import { Action } from '@stacksjs/actions/runtime'
import { revokeApiKey } from '@stacksjs/auth'
import { response } from '@stacksjs/router'
import { findTeamKey } from '../../Support/apiKeys'
import { auditKey } from '../../Support/audit'

/**
 * Revoke a key. It stops working at once in this process and within
 * `config.auth.apiKeys.cacheTtlSeconds` in every other one.
 */
export default new Action({
  name: 'RevokeApiKeyAction',
  description: 'Revoke an API key',
  method: 'POST',

  async handle(request) {
    const { project, key } = await findTeamKey(request, String(request.getParam('project')), String(request.getParam('key')))
    if (key.revokedAt)
      return response.json({ data: { id: key.uuid, revoked: true } })
    await revokeApiKey(key.id)
    await auditKey('revoked', project, key)
    return response.json({ data: { id: key.uuid, revoked: true } })
  },
})
