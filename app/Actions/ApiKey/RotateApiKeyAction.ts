import { Action } from '@stacksjs/actions/runtime'
import { rotateApiKey } from '@stacksjs/auth'
import { config } from '@stacksjs/config'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { activeKeyCount, findTeamKey, presentKey } from '../../Support/apiKeys'
import { auditKey } from '../../Support/audit'

/**
 * Replace a key with a new one of the same type, actions and restrictions.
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
    if (key.suspendedAt)
      throw new HttpError(409, 'The key is suspended; contact support before rotating it.')
    // The successor is one more active key until the old one's overlap ends.
    const max = config.searchhq.keys.maxPerProject
    if (await activeKeyCount(project.id as number) >= max)
      throw new HttpError(409, `A project can have at most ${max} active keys; revoke one before rotating.`)
    const overlapSeconds = rotationOverlap(request.get('overlap_seconds'))
    const { plaintext, key: successor } = await rotateApiKey(key.id, { overlapSeconds })
    const validUntil = new Date(Date.now() + overlapSeconds * 1000).toISOString()
    await auditKey('rotated', project, key, { properties: { successor: successor.uuid, successor_hint: successor.hint, overlap_seconds: overlapSeconds } })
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
