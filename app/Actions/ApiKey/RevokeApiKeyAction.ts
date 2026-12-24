import { Action } from '@stacksjs/actions/runtime'
import { response } from '@stacksjs/router'
import { findTeamKey } from '../../Support/apiKeys'
import { auditKey } from '../../Support/audit'
import { revokeProjectKey } from '../../Support/projectKeys'

/**
 * Revoke a key, here and on the search engine. When the engine does not
 * answer this fails, because the key may still search: revoking it again
 * retries, and so does the ReconcileEngineKeys job.
 */
export default new Action({
  name: 'RevokeApiKeyAction',
  description: 'Revoke an API key',
  method: 'POST',

  async handle(request) {
    const { project, key } = await findTeamKey(request, String(request.getParam('project')), String(request.getParam('key')))
    try {
      await revokeProjectKey(key)
    }
    finally {
      // Revoked here even if the engine did not answer.
      if (!key.revokedAt)
        await auditKey('revoked', project, key)
    }
    return response.json({ data: { id: key.uuid, revoked: true } })
  },
})
