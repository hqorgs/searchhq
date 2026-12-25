import type { ApiKeyRecord } from '@stacksjs/auth'
import { createApiKey, listApiKeys, revokeApiKey, verifyApiKeyValue } from '@stacksjs/auth'
import { sqlDateTime } from '@stacksjs/database'
import { HttpError } from '@stacksjs/error-handling'
import { logActivity } from '@stacksjs/orm'
import { getCurrentRequest, parseBearerToken } from '@stacksjs/router'
import { run } from '../Billing/sql'
import { isKeyActive } from './apiKeys'

/**
 * Keys for `/api/projects`, so that CI or Terraform can make projects, keys
 * and collections. One belongs to a team rather than a person and does what a
 * role of the team may do there. It reaches nothing else: not billing, the
 * members, the audit log, or other management keys. The engine never hears of it.
 */

/** What a key may do, and the role whose permissions that is (config/searchhq.ts). */
export const KEY_ACCESS = { read: 'viewer', write: 'member', full: 'admin' } as const
export type KeyAccess = keyof typeof KEY_ACCESS
export const KEY_ACCESSES = Object.keys(KEY_ACCESS) as KeyAccess[]

export const MOST_MANAGEMENT_KEYS = 10
const REACHES = /^\/api\/projects(?:\/|$)/
const SCOPE = 'access:'

const ownerOf = (teamId: number) => ({ type: 'Team', id: teamId })

/** The key a request was let in with, as app/Middleware/Auth.ts left it there. */
export interface ManagementKey { id: number, name: string, hint: string, teamId: number, role: string }
type Keyed = { _managementKey?: ManagementKey }

export const managementKeyOf = (request: unknown): ManagementKey | null => (request as Keyed | undefined)?._managementKey ?? null

/**
 * Let a request in by the management key in its `Authorization` header. Says
 * whether there was one. Only that header: a request with it needs no CSRF token.
 */
export async function admitManagementKey(request: { headers: Headers, url: string }): Promise<boolean> {
  const token = parseBearerToken(request.headers.get('authorization') ?? '')
  if (!token?.startsWith('searchhq_'))
    return false
  const verified = await verifyApiKeyValue(token)
  if (!verified.ok)
    throw new HttpError(verified.status, verified.message)
  const { key } = verified
  if (key.ownerType !== ownerOf(0).type)
    throw new HttpError(401, 'This key belongs to a project and works on the search engine. Here you need a management key, made in the team\'s settings.')
  if (!REACHES.test(new URL(request.url).pathname))
    throw new HttpError(403, 'A management key reaches /api/projects and what is below it, and nothing else.')
  ;(request as Keyed)._managementKey = { id: key.id, name: key.name, hint: key.hint, teamId: Number(key.ownerId), role: KEY_ACCESS[accessOf(key)] }
  return true
}

const accessOf = (key: Pick<ApiKeyRecord, 'scopes'>): KeyAccess => KEY_ACCESSES.find(access => key.scopes.includes(`${SCOPE}${access}`)) ?? 'read'

function present(key: ApiKeyRecord) {
  return { id: key.uuid, name: key.name, access: accessOf(key), hint: key.hint, expiresAt: key.expiresAt, lastUsedAt: key.lastUsedAt, createdAt: key.createdAt }
}

/** The team's keys that still work, the newest first. */
export async function managementKeys(teamId: number) {
  return (await listApiKeys(ownerOf(teamId))).filter(key => isKeyActive(key)).sort((a, b) => b.id - a.id).map(present)
}

function activeKeys(teamId: number, upToId = Number.MAX_SAFE_INTEGER): number {
  const [row] = run('SELECT COUNT(*) AS held FROM api_keys WHERE owner_type = ? AND owner_id = ? AND id <= ? AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > ?)', [ownerOf(teamId).type, String(teamId), upToId, sqlDateTime()])
  return Number(row?.held ?? 0)
}

/** Make a key. The whole of it is in this answer and never shown again. */
export async function createManagementKey(teamId: number, input: { name: string, access: KeyAccess, expiresAt: Date | null }) {
  const full = () => new HttpError(409, `A team can have ${MOST_MANAGEMENT_KEYS} management keys. Revoke one first.`)
  if (activeKeys(teamId) >= MOST_MANAGEMENT_KEYS)
    throw full()
  const { plaintext, key } = await createApiKey({ owner: ownerOf(teamId), name: input.name, kind: 'secret', scopes: [`${SCOPE}${input.access}`], expiresAt: input.expiresAt })
  // Counted again: requests made at once all saw room for one more.
  if (activeKeys(teamId, key.id) > MOST_MANAGEMENT_KEYS) {
    await revokeApiKey(key.id)
    throw full()
  }
  await audited('created', 'Created a management key; the key was shown once', teamId, key)
  return { ...present(key), key: plaintext }
}

export async function revokeManagementKey(teamId: number, uuid: string): Promise<void> {
  const key = (await listApiKeys(ownerOf(teamId))).find(candidate => candidate.uuid === uuid)
  if (!key)
    throw new HttpError(404, 'This team has no such management key.')
  if (key.revokedAt)
    return
  await revokeApiKey(key.id)
  await audited('revoked', 'Revoked a management key', teamId, key)
}

async function audited(event: 'created' | 'revoked', description: string, teamId: number, key: ApiKeyRecord): Promise<void> {
  await logActivity({ type: `management_key.${event}`, description, subject: { type: 'ApiKey', id: key.id }, teamId, properties: { key: key.uuid, name: key.name, access: accessOf(key), hint: key.hint } })
}

/** A deleted team's keys stop at once and are forgotten. Revoked first: a missing one may still be cached. */
export async function eraseManagementKeys(teamId: number): Promise<void> {
  for (const key of await listApiKeys(ownerOf(teamId))) {
    if (!key.revokedAt)
      await revokeApiKey(key.id)
  }
  run('DELETE FROM api_keys WHERE owner_type = ? AND owner_id = ?', [ownerOf(teamId).type, String(teamId)])
}

/** Who the audit log names for what this request does, when it is a key and not a person. */
export function keyCauser(): string | undefined {
  const key = managementKeyOf(getCurrentRequest())
  return key ? `ManagementKey:${key.name} (${key.hint})` : undefined
}

/** Name the key in the entries a model filed by itself for this request: those know only of people. */
export function nameKeyInLog(teamId: number): void {
  const causer = keyCauser()
  const requestId = (getCurrentRequest() as { _requestId?: string } | undefined)?._requestId
  if (causer && requestId)
    run('UPDATE activities SET causer = ? WHERE team_id = ? AND request_id = ? AND causer IS NULL', [causer, teamId, requestId])
}
