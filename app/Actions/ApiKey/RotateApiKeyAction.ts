import { Action } from '@stacksjs/actions/runtime'
import { config } from '@stacksjs/config'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { checkKeyRules, expiryDate, findTeamKey, isKeyActive, isReplaced, keyActions, keyCollections, keyOrigins, keyType, presentKey, requireRoomForKey, stringList } from '../../Support/apiKeys'
import { auditKey } from '../../Support/audit'
import { issueProjectKey, retireProjectKey } from '../../Support/projectKeys'

/**
 * Replace a key with a new one of the same type, and the same actions,
 * collections, restrictions and expiry unless the request names others: this
 * is how what a key may do changes, since the engine cannot change a key in
 * place, and how one with an expiry is renewed (`expires_at`, null for none).
 * The old key keeps working for the overlap the member chose
 * (`overlap_seconds`, one of `config.searchhq.keys.rotationOverlapChoices`),
 * or `rotationOverlapSeconds` when none is given, so clients can move without
 * an outage, then stops. The new key is in this response only.
 */
export default new Action({
  name: 'RotateApiKeyAction',
  description: 'Rotate an API key, keeping the old one valid for an overlap',
  method: 'POST',

  async handle(request) {
    const { project, key } = await findTeamKey(request, String(request.getParam('project')), String(request.getParam('key')))
    if (project.archivedAt)
      throw new HttpError(409, 'This project is archived; restore it before rotating keys.')
    if (key.revokedAt)
      throw new HttpError(409, 'The key is revoked; create a new one.')
    if (!isKeyActive(key))
      throw new HttpError(409, 'The key has expired; create a new one.')
    if (key.suspendedAt)
      throw new HttpError(409, 'The key is suspended; contact support before rotating it.')
    if (isReplaced(key))
      throw new HttpError(409, 'This key was already rotated and stops when its overlap ends. Rotate the key that replaced it.')
    // The successor is one more active key until the old one's overlap ends.
    await requireRoomForKey(Number(project.id))
    const overlapSeconds = rotationOverlap(request.get('overlap_seconds'))
    const given = (name: string, current: string[]) => request.get(name) === undefined || request.get(name) === null ? current : stringList(request.get(name))
    const rules = checkKeyRules({
      type: keyType(key),
      actions: given('actions', keyActions(key)),
      collections: given('collections', keyCollections(key)),
      allowedOrigins: given('allowed_origins', keyOrigins(key)),
      allowedIps: given('allowed_ips', key.allowedIps),
    })
    const { plaintext, key: successor } = await issueProjectKey(project, { name: key.name, rules, expiresAt: request.has('expires_at') ? expiryDate(request.get('expires_at')) : key.expiresAt })
    const validUntil = (await retireProjectKey(key, overlapSeconds)).toISOString()
    await auditKey('rotated', project, key, { properties: { successor: successor.uuid, successor_hint: successor.hint, overlap_seconds: overlapSeconds, actions: rules.actions, collections: rules.collections } })
    return response.json({ data: { ...presentKey(successor), key: plaintext, previousKeyValidUntil: validUntil } }, 201)
  },
})

/** The overlap a rotation asked for: one of the configured choices, or the default when absent. */
export function rotationOverlap(raw: unknown): number {
  const choices = config.searchhq.keys.rotationOverlapChoices as readonly number[]
  if (raw === undefined || raw === null || raw === '')
    return config.searchhq.keys.rotationOverlapSeconds
  const seconds = Number(raw)
  if (!Number.isInteger(seconds) || !choices.includes(seconds))
    throw new HttpError(422, `overlap_seconds must be one of ${choices.join(', ')}.`)
  return seconds
}
