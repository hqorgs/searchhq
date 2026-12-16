import { Action } from '@stacksjs/actions/runtime'
import { updateApiKey } from '@stacksjs/auth'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { checkKeyRules, findTeamKey, keyActions, keyCollections, keyOrigins, keyType, originsFor, presentKey, scopesFor, stringList } from '../../Support/apiKeys'
import { auditKey } from '../../Support/audit'

/**
 * Rename a key or change its actions, collections and restrictions; the key
 * itself and its type do not change. An admin key stays an admin key: to
 * narrow one, create a scoped key and revoke it.
 */
export default new Action({
  name: 'UpdateApiKeyAction',
  description: 'Change an API key\'s name, actions, collections or restrictions',
  method: 'PATCH',

  async handle(request) {
    const { project, key } = await findTeamKey(request, String(request.getParam('project')), String(request.getParam('key')))
    if (key.revokedAt)
      throw new HttpError(409, 'The key is revoked.')
    const has = (name: string) => request.get(name) !== undefined && request.get(name) !== null
    const rules = checkKeyRules({
      type: keyType(key),
      actions: has('actions') ? stringList(request.get('actions')) : keyActions(key),
      collections: has('collections') ? stringList(request.get('collections')) : keyCollections(key),
      allowedOrigins: has('allowed_origins') ? stringList(request.get('allowed_origins')) : keyOrigins(key),
      allowedIps: has('allowed_ips') ? stringList(request.get('allowed_ips')) : key.allowedIps,
    })
    const name = has('name') ? String(request.get('name')).trim() : undefined
    if (name !== undefined && (!name || name.length > 100))
      throw new HttpError(422, 'A key needs a name of at most 100 characters.')

    const updated = await updateApiKey(key.id, {
      ...(name !== undefined ? { name } : {}),
      scopes: scopesFor(rules),
      allowedOrigins: originsFor(rules),
      allowedIps: rules.allowedIps,
    })
    if (!updated)
      throw new HttpError(404, 'API key not found.')

    const before: Record<string, unknown> = { name: key.name, actions: keyActions(key), collections: keyCollections(key), allowed_origins: keyOrigins(key), allowed_ips: key.allowedIps }
    const after: Record<string, unknown> = { name: updated.name, actions: keyActions(updated), collections: keyCollections(updated), allowed_origins: keyOrigins(updated), allowed_ips: updated.allowedIps }
    const changes: Record<string, { from: unknown, to: unknown }> = {}
    for (const field of Object.keys(after)) {
      if (JSON.stringify(before[field]) !== JSON.stringify(after[field]))
        changes[field] = { from: before[field], to: after[field] }
    }
    if (Object.keys(changes).length > 0)
      await auditKey('updated', project, updated, { changes })
    return response.json({ data: presentKey(updated) })
  },
})
