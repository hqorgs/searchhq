import { Action } from '@stacksjs/actions/runtime'
import { updateApiKey } from '@stacksjs/auth'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { checkKeyRules, expiryDate, findTeamKey, keyActions, keyCollections, keyOrigins, keyType, originsFor, presentKey, stringList } from '../../Support/apiKeys'
import { auditKey } from '../../Support/audit'
import { givenName, refuseUnknownFields } from '../../Support/input'
import { refuseUnenforcedLimits } from '../../Support/projectKeys'

/**
 * Rename a key, or change where it may be used from. What it may do is fixed:
 * the engine cannot change a key without having it, and only its owner does.
 * Rotating issues a key with other actions or collections.
 */
export default new Action({
  name: 'UpdateApiKeyAction',
  description: 'Change an API key\'s name or restrictions',
  method: 'PATCH',

  async handle(request) {
    refuseUnknownFields(request, ['name', 'actions', 'collections', 'allowed_origins', 'allowed_ips', 'expires_at'])
    const { project, key } = await findTeamKey(request, String(request.getParam('project')), String(request.getParam('key')))
    if (project.archivedAt)
      throw new HttpError(409, 'This project is archived. Restore it before changing its keys.')
    if (key.revokedAt)
      throw new HttpError(409, 'The key is revoked.')
    if (key.suspendedAt)
      throw new HttpError(409, 'The key is suspended. Contact support before changing it.')
    const changed = (name: string, current: string[]) => request.get(name) !== undefined && request.get(name) !== null
      && stringList(request.get(name)).sort().join() !== [...current].sort().join()
    if (changed('actions', keyActions(key)) || changed('collections', keyCollections(key)))
      throw new HttpError(409, 'What a key may do cannot change. Rotate the key and give the new one the actions and collections it needs.')
    if (request.has('expires_at') && expiryDate(request.get('expires_at'))?.getTime() !== key.expiresAt?.getTime())
      throw new HttpError(409, 'When a key ends cannot change. Rotate the key and give the new one another date.')
    const has = (name: string) => request.get(name) !== undefined && request.get(name) !== null
    const limits = {
      allowedOrigins: has('allowed_origins') ? stringList(request.get('allowed_origins')) : keyOrigins(key),
      allowedIps: has('allowed_ips') ? stringList(request.get('allowed_ips')) : key.allowedIps,
    }
    if (has('allowed_origins') || has('allowed_ips')) {
      // Checked as a key that may only search, or one that may do anything: only the limits are new.
      const type = keyType(key)
      checkKeyRules({ type: type === 'search' ? 'search' : 'admin', actions: [], collections: [], ...limits })
      refuseUnenforcedLimits(limits)
    }
    const name = has('name') ? givenName(request.get('name'), 'A key needs a name of at most 100 characters.') : undefined

    const updated = await updateApiKey(key.id, {
      ...(name !== undefined ? { name } : {}),
      allowedOrigins: originsFor({ type: keyType(key), ...limits }),
      allowedIps: limits.allowedIps,
    })
    if (!updated)
      throw new HttpError(404, 'API key not found.')

    const before: Record<string, unknown> = { name: key.name, allowed_origins: keyOrigins(key), allowed_ips: key.allowedIps }
    const after: Record<string, unknown> = { name: updated.name, allowed_origins: keyOrigins(updated), allowed_ips: updated.allowedIps }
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
