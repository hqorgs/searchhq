import { Action } from '@stacksjs/actions/runtime'
import { updateApiKey } from '@stacksjs/auth'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { expiryDate, findTeamKey, keyActions, keyCollections, keyOrigins, presentKey, stringList } from '../../Support/apiKeys'
import { auditKey } from '../../Support/audit'
import { givenName, refuseUnknownFields } from '../../Support/input'

/**
 * Rename a key. What it may do and where it may be used from are fixed: the
 * engine cannot change a key without having it, and only its owner does.
 * Rotating issues a key with other rules.
 */
export default new Action({
  name: 'UpdateApiKeyAction',
  description: 'Change an API key\'s name',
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
    if (changed('allowed_origins', keyOrigins(key)) || changed('allowed_ips', key.allowedIps))
      throw new HttpError(409, 'Where a key may be used from cannot change. Rotate the key and give the new one the limits it needs.')
    if (request.has('expires_at') && expiryDate(request.get('expires_at'))?.getTime() !== key.expiresAt?.getTime())
      throw new HttpError(409, 'When a key ends cannot change. Rotate the key and give the new one another date.')
    const given = request.get('name')
    const name = given === undefined || given === null ? key.name : givenName(given, 'A key needs a name of at most 100 characters.')

    const updated = await updateApiKey(key.id, { name })
    if (!updated)
      throw new HttpError(404, 'API key not found.')

    if (updated.name !== key.name)
      await auditKey('updated', project, updated, { changes: { name: { from: key.name, to: updated.name } } })
    return response.json({ data: presentKey(updated) })
  },
})
