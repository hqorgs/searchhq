/**
 * SearchHQ's API keys, on the framework's `@stacksjs/auth` keys: each key
 * belongs to a project, which belongs to a team, and is only ever reached
 * through the requester's team.
 *
 * There are three types, the ones a search service needs:
 *
 * - **Admin** keys (`searchhq_sk_`) do everything in their project: create
 *   and drop collections, write documents, manage other keys. They stay on
 *   servers and may be limited to IP ranges.
 * - **Search-only** keys (`searchhq_pk_`) can only search. They are safe to
 *   ship in a browser or an app, and may be limited to origins and to some
 *   collections.
 * - **Scoped** keys (`searchhq_sk_`) do a chosen list of actions on a chosen
 *   list of collections: an indexer that may only write `products`, or a
 *   backend that may only read usage. Some actions come together
 *   (`ACTION_NEEDS`).
 *
 * A key's actions and its collection patterns are both stored as its scopes:
 * an action is `documents:write`, a collection limit is `collection:products`
 * (a trailing `*` matches a prefix). A key with no `collection:` scope may
 * touch every collection of its project.
 *
 * The database holds a SHA-256 of each key and a hint (its prefix and a few
 * characters from each end, `searchhq_sk_AbCd…wxYz`); the full key is
 * returned once, at creation or rotation.
 */

import type { ApiKeyKind, ApiKeyRecord, TeamAuthRequest } from '@stacksjs/auth'
import type { EngineRole } from './pool/keys'
import { listApiKeys } from '@stacksjs/auth'
import { config } from '@stacksjs/config'
import { sqlDateTime } from '@stacksjs/database'
import { HttpError } from '@stacksjs/error-handling'
import { run } from '../Billing/sql'
import { findTeamProject } from './projects'

export const KEY_TYPES = ['admin', 'search', 'scoped'] as const
export type KeyType = typeof KEY_TYPES[number]

/** What a key may be allowed to do. `*` is every action, and only an admin key holds it. */
export const KEY_ACTIONS = [
  'search',
  'documents:read',
  'documents:write',
  'collections:read',
  'collections:write',
  'aliases:write',
  'synonyms:write',
  'curation:write',
  'keys:manage',
  'usage:read',
] as const
export type KeyAction = typeof KEY_ACTIONS[number]

const READ: KeyAction[] = ['search', 'collections:read']
const DOCUMENTS: KeyAction[] = [...READ, 'documents:read', 'documents:write']
const MANAGE: KeyAction[] = [...DOCUMENTS, 'collections:write', 'aliases:write', 'synonyms:write', 'curation:write']

/**
 * The actions that come together, because the engine has three roles
 * (`EngineRole`) and nothing between them: a key that may write documents can
 * read them too. A key has to name all of them, so that what the dashboard
 * lists is what the key can really do.
 */
export const ACTION_NEEDS: Record<KeyAction, KeyAction[]> = {
  'search': [],
  'collections:read': READ,
  'documents:read': DOCUMENTS,
  'documents:write': DOCUMENTS,
  'collections:write': MANAGE,
  'aliases:write': MANAGE,
  'synonyms:write': MANAGE,
  'curation:write': MANAGE,
  'keys:manage': [],
  'usage:read': [],
}

/** The engine role a key's actions add up to. Null for one that only uses SearchHQ's own API. */
export function engineRole(actions: readonly string[]): EngineRole | null {
  if (actions.includes(ALL_ACTIONS) || actions.includes('collections:write'))
    return 'admin'
  if (actions.includes('documents:write'))
    return 'write'
  return actions.includes('search') ? 'search' : null
}

/** The scope an admin key holds: everything, now and as actions are added. */
export const ALL_ACTIONS = '*'

/**
 * What a search-only key with no origin limit is stored with. The framework
 * requires a publishable key to name its origins and reads `*` as any.
 */
export const ANY_ORIGIN = '*'

/** The prefix that marks a scope as a collection limit rather than an action. */
export const COLLECTION_SCOPE = 'collection:'

/** A collection name (`COLLECTION_NAME` in pool/collections.ts), or a prefix ending in `*`. */
const COLLECTION_PATTERN = /^[\w-]{1,64}\*?$|^\*$/

/** The owner reference keys use for a project. */
export const projectOwner = (projectId: number) => ({ type: 'Project', id: projectId })

/** The framework's kind for each type: only a search-only key may be published. */
export function kindFor(type: KeyType): ApiKeyKind {
  return type === 'search' ? 'publishable' : 'secret'
}

/** A key's type, read back from what is stored. */
export function keyType(key: Pick<ApiKeyRecord, 'kind' | 'scopes'>): KeyType {
  if (key.kind === 'publishable')
    return 'search'
  return key.scopes.includes(ALL_ACTIONS) ? 'admin' : 'scoped'
}

/** The actions among a key's scopes. */
export function keyActions(key: Pick<ApiKeyRecord, 'scopes'>): string[] {
  return key.scopes.filter(scope => !scope.startsWith(COLLECTION_SCOPE))
}

/** The collection patterns a key is limited to; empty means every collection. */
export function keyCollections(key: Pick<ApiKeyRecord, 'scopes'>): string[] {
  return key.scopes.filter(scope => scope.startsWith(COLLECTION_SCOPE)).map(scope => scope.slice(COLLECTION_SCOPE.length))
}

/**
 * Whether a key can still authenticate: not revoked and not past its expiry.
 * A rotated key expires when its overlap ends, so it stops counting then.
 */
export function isKeyActive(key: Pick<ApiKeyRecord, 'revokedAt' | 'expiresAt'>, at: Date = new Date()): boolean {
  return !key.revokedAt && (!key.expiresAt || key.expiresAt.getTime() > at.getTime())
}

/** How many of the project's keys count toward `keys.maxPerProject`: the active ones. */
export async function activeKeyCount(projectId: number, upToId = Number.POSITIVE_INFINITY): Promise<number> {
  return (await listApiKeys(projectOwner(projectId))).filter(key => isKeyActive(key) && Number(key.id) <= upToId).length
}

/** Refuses a key past `keys.maxPerProject`. With `madeId`, whether a key just made is within it. */
export async function requireRoomForKey(projectId: number, madeId?: number): Promise<void> {
  const max = config.searchhq.keys.maxPerProject
  if (madeId === undefined ? await activeKeyCount(projectId) >= max : await activeKeyCount(projectId, madeId) > max)
    throw new HttpError(409, `A project can have at most ${max} active keys. Revoke one first.`)
}

/** How many active keys of each type the team's projects have. */
export function activeKeysByProject(teamId: number): Map<number, Record<KeyType, number>> {
  const rows = run(
    `SELECT k.owner_id, k.kind, k.scopes FROM api_keys k JOIN projects p ON CAST(p.id AS TEXT) = CAST(k.owner_id AS TEXT)
     WHERE p.team_id = ? AND k.owner_type = ? AND k.revoked_at IS NULL AND (k.expires_at IS NULL OR k.expires_at > ?)`,
    [teamId, projectOwner(0).type, sqlDateTime()],
  )
  const counts = new Map<number, Record<KeyType, number>>()
  for (const row of rows) {
    const id = Number(row.owner_id)
    const scopes = (typeof row.scopes === 'string' ? JSON.parse(row.scopes) : row.scopes ?? []) as string[]
    const count = counts.get(id) ?? { admin: 0, search: 0, scoped: 0 }
    count[keyType({ kind: row.kind as ApiKeyRecord['kind'], scopes })]++
    counts.set(id, count)
  }
  return counts
}

export interface KeyRules {
  type: KeyType
  actions: string[]
  collections: string[]
  allowedOrigins: string[]
  allowedIps: string[]
}

const IPV4_PART = '(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)'
const IPV4_RE = new RegExp(`^${IPV4_PART}(?:\\.${IPV4_PART}){3}(?:/(?:3[0-2]|[12]?\\d))?$`)
const IPV6_HEXTET_RE = /^[0-9a-f]{1,4}$/i
const IPV6_PREFIX_RE = /^(?:12[0-8]|1[01]\d|[1-9]?\d)$/

function isValidIpv6(addr: string): boolean {
  if (!addr || addr.includes(':::'))
    return false
  const parts = addr.split('::')
  if (parts.length > 2)
    return false
  if (parts.length === 2) {
    const left = parts[0] === '' ? [] : parts[0]!.split(':')
    const right = parts[1] === '' ? [] : parts[1]!.split(':')
    if (left.length + right.length >= 8)
      return false
    return [...left, ...right].every(group => IPV6_HEXTET_RE.test(group))
  }
  const groups = addr.split(':')
  return groups.length === 8 && groups.every(group => IPV6_HEXTET_RE.test(group))
}

/**
 * Second-level labels that registries sell under a country code, as in
 * example.co.uk or example.com.au: `*.co.uk` names every company in the UK.
 */
const COUNTRY_SECOND_LEVELS = new Set(['ac', 'co', 'com', 'edu', 'gen', 'go', 'gob', 'gov', 'ltd', 'me', 'mil', 'ne', 'net', 'nhs', 'nic', 'or', 'org', 'plc', 'sch'])

/**
 * Hosting suffixes where anyone can claim a subdomain: `*.github.io` would let
 * every GitHub Pages site use the key. Not the whole Public Suffix List, the
 * ones a customer is likely to type.
 */
const SHARED_HOSTING_SUFFIXES = new Set([
  'amplifyapp.com', 'appspot.com', 'azurestaticapps.net', 'azurewebsites.net', 'blogspot.com', 'cloudfront.net',
  'firebaseapp.com', 'fly.dev', 'github.io', 'gitlab.io', 'glitch.me', 'herokuapp.com', 'myshopify.com',
  'netlify.app', 'ngrok-free.app', 'ngrok.io', 'onrender.com', 'pages.dev', 'repl.co', 's3.amazonaws.com',
  'surge.sh', 'vercel.app', 'web.app', 'workers.dev', 'wordpress.com',
])

/** Whether `domain` is a suffix many unrelated owners register under. */
function isPublicSuffix(domain: string): boolean {
  const labels = domain.toLowerCase().split('.')
  if (labels.length < 2)
    return true
  if (SHARED_HOSTING_SUFFIXES.has(domain.toLowerCase()))
    return true
  return labels.length === 2 && labels[1]!.length === 2 && COUNTRY_SECOND_LEVELS.has(labels[0]!)
}

function validateOrigin(origin: string): void {
  if (origin === '*' || origin === 'null')
    throw new HttpError(422, `Allowed origin "${origin}" is too broad; leave the list empty to allow any origin, or name a scheme and host such as https://app.example.com.`)
  // Allow a wildcard subdomain such as https://*.example.com, never https://*.com
  const normalized = origin.replace(/^(https?:\/\/)\*\./i, '$1sub.')
  let parsed: URL
  try {
    parsed = new URL(normalized)
  }
  catch {
    throw new HttpError(422, `Allowed origin "${origin}" is not a valid URL origin.`)
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')
    throw new HttpError(422, `Allowed origin "${origin}" must use http:// or https://.`)
  if (parsed.username || parsed.password || parsed.search || parsed.hash || (parsed.pathname !== '/' && parsed.pathname !== ''))
    throw new HttpError(422, `Allowed origin "${origin}" must be an origin without path, query, or credentials.`)
  if (origin.includes('*.') && (parsed.hostname.split('.').length < 3 || isPublicSuffix(parsed.hostname.slice('sub.'.length))))
    throw new HttpError(422, `Wildcard origin "${origin}" must include a domain you own under the wildcard (e.g. https://*.example.com), not a public suffix.`)
}

function validateIpOrCidr(entry: string): void {
  if (IPV4_RE.test(entry))
    return
  if (entry.includes(':')) {
    const slashParts = entry.split('/')
    if (slashParts.length <= 2) {
      const [addr, prefix] = slashParts
      const prefixValid = prefix === undefined || IPV6_PREFIX_RE.test(prefix)
      if (addr && prefixValid && isValidIpv6(addr))
        return
    }
  }
  throw new HttpError(422, `Allowed IP "${entry}" is not a valid IPv4/IPv6 address or CIDR range.`)
}

/**
 * Checks a key's actions, collections and restrictions against its type, and
 * returns the rules as they are stored, with each type's fixed actions filled
 * in. Throws 422 naming the field.
 */
export function checkKeyRules(rules: KeyRules): KeyRules {
  if (!(KEY_TYPES as readonly string[]).includes(rules.type))
    throw new HttpError(422, `type must be one of ${KEY_TYPES.join(', ')}.`)

  let actions = rules.actions
  if (rules.type === 'admin') {
    if (actions.some(action => action !== ALL_ACTIONS))
      throw new HttpError(422, 'An admin key holds every action; create a scoped key to choose them.')
    if (rules.collections.length)
      throw new HttpError(422, 'An admin key reaches every collection; create a scoped key to limit them.')
    actions = [ALL_ACTIONS]
  }
  else if (rules.type === 'search') {
    if (actions.some(action => action !== 'search'))
      throw new HttpError(422, 'A search-only key can only search; create a scoped key for other actions.')
    actions = ['search']
  }
  else {
    if (!actions.length)
      throw new HttpError(422, `A scoped key needs at least one action: ${KEY_ACTIONS.join(', ')}.`)
    for (const action of actions) {
      if (action === ALL_ACTIONS)
        throw new HttpError(422, 'A scoped key names its actions; create an admin key for all of them.')
      if (!(KEY_ACTIONS as readonly string[]).includes(action))
        throw new HttpError(422, `Unknown action "${action}"; one of ${KEY_ACTIONS.join(', ')}.`)
    }
    for (const action of actions) {
      const missing = ACTION_NEEDS[action as KeyAction].filter(needed => !actions.includes(needed))
      if (missing.length)
        throw new HttpError(422, `A key with ${action} can also do ${missing.join(', ')}; add ${missing.length === 1 ? 'it' : 'them'} to the actions.`)
    }
  }

  const max = config.searchhq.keys.maxCollectionsPerKey
  if (rules.collections.length > max)
    throw new HttpError(422, `A key can be limited to at most ${max} collections.`)
  for (const collection of rules.collections) {
    if (!COLLECTION_PATTERN.test(collection))
      throw new HttpError(422, `Collection "${collection}" is not a valid name or prefix: use up to 64 letters, digits, "_" and "-", with an optional trailing "*".`)
  }
  // `*` alone is "every collection", which is what no limit means.
  const collections = rules.collections.includes('*') ? [] : rules.collections

  if (rules.type === 'search') {
    for (const origin of rules.allowedOrigins)
      validateOrigin(origin)
    if (rules.allowedIps.length)
      throw new HttpError(422, 'IP restrictions are for admin and scoped keys; a search-only key is restricted by origin.')
  }
  else {
    if (rules.allowedOrigins.length)
      throw new HttpError(422, 'Origin restrictions are for search-only keys; admin and scoped keys are restricted by IP.')
    for (const ip of rules.allowedIps)
      validateIpOrCidr(ip)
  }

  return { ...rules, actions, collections }
}

/** The origins a key with these (checked) rules is stored with. */
export function originsFor(rules: Pick<KeyRules, 'type' | 'allowedOrigins'>): string[] {
  return rules.type === 'search' && rules.allowedOrigins.length === 0 ? [ANY_ORIGIN] : rules.allowedOrigins
}

/** The origins a key is limited to; empty means any origin. */
export function keyOrigins(key: Pick<ApiKeyRecord, 'allowedOrigins'>): string[] {
  return key.allowedOrigins.filter(origin => origin !== ANY_ORIGIN)
}

/** The scopes a key with these (checked) rules is stored with. */
export function scopesFor(rules: Pick<KeyRules, 'actions' | 'collections'>): string[] {
  return [...rules.actions, ...rules.collections.map(collection => `${COLLECTION_SCOPE}${collection}`)]
}

/** A list field from a request body: an array of non-empty strings, or a comma-separated string. */
export function stringList(raw: unknown): string[] {
  const items = Array.isArray(raw) ? raw : typeof raw === 'string' && raw.trim() ? raw.split(',') : []
  return [...new Set(items.map(v => String(v).trim()).filter(Boolean))]
}

/** A key of a project of the requester's team, or 404. */
export async function findTeamKey(request: TeamAuthRequest, projectUuid: string, keyUuid: string): Promise<{ project: Awaited<ReturnType<typeof findTeamProject>>, key: ApiKeyRecord }> {
  const project = await findTeamProject(request, projectUuid)
  const key = (await listApiKeys(projectOwner(project.id as number))).find(k => k.uuid === keyUuid)
  if (!key)
    throw new HttpError(404, 'API key not found.')
  return { project, key }
}

/** A key as the API shows it: never the hash, only the hint. */
export function presentKey(key: ApiKeyRecord) {
  return {
    id: key.uuid,
    name: key.name,
    type: keyType(key),
    prefix: key.prefix,
    hint: key.hint,
    actions: keyActions(key),
    collections: keyCollections(key),
    allowedOrigins: keyOrigins(key),
    allowedIps: key.allowedIps,
    expiresAt: key.expiresAt,
    lastUsedAt: key.lastUsedAt,
    revokedAt: key.revokedAt,
    createdAt: key.createdAt,
  }
}
