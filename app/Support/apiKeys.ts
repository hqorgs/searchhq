/**
 * SearchHQ's API keys, on the framework's `@stacksjs/auth` keys: each key
 * belongs to a project, which belongs to a team, and is only ever reached
 * through the requester's team.
 *
 * There are three types, the ones a search service needs:
 *
 * - **Admin** keys (`searchhq_sk_`) do everything in their project: create
 *   and drop collections, write documents, change its rules. They stay on
 *   servers and may be limited to IP ranges.
 * - **Search-only** keys (`searchhq_pk_`) can only search. They are safe to
 *   ship in a browser or an app, and may be limited to origins and to some
 *   collections.
 * - **Scoped** keys (`searchhq_sk_`) do a chosen list of actions on a chosen
 *   list of collections: an indexer that may only write `products`, or a
 *   backend that may only read usage.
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
  'usage:read',
] as const
export type KeyAction = typeof KEY_ACTIONS[number]

/**
 * What each action lets a key do on the engine, by the engine's own names for
 * it (the Typesense ones, and the Meilisearch ones where no Typesense action
 * covers the request). The engine checks every request against these, so a key
 * can do what the dashboard lists and nothing else. None of them reaches
 * `/keys`: a key made on the engine would be in no dashboard.
 */
const ENGINE_ACTIONS: Record<KeyAction, readonly string[]> = {
  'search': ['documents:search'],
  'documents:read': ['documents:get', 'documents:export'],
  'documents:write': ['documents:create', 'documents:upsert', 'documents:update', 'documents:emplace', 'documents:import', 'documents:delete'],
  'collections:read': ['collections:get', 'collections:list', 'aliases:get', 'aliases:list'],
  'collections:write': ['collections:create', 'collections:update', 'collections:delete', 'indexes.*', 'settings.*', 'tasks.get', 'presets:*', 'stopwords:*'],
  'aliases:write': ['aliases:*'],
  'synonyms:write': ['synonyms:*'],
  'curation:write': ['overrides:*'],
  // Read through SearchHQ's own API.
  'usage:read': [],
}

/**
 * What an admin key may do on the engine besides. Never the engine's `*`: that
 * takes in making keys no dashboard shows, and snapshots and dumps, which copy
 * a whole project onto the disk all customers share, count against no limit
 * and outlive the project.
 */
const ENGINE_ADMIN_ACTIONS = ['tasks.*', 'stats.*'] as const

/** The engine actions a key's actions add up to. None for a key that only uses SearchHQ's own API. */
export function engineActions(actions: readonly string[]): string[] {
  if (actions.includes(ALL_ACTIONS))
    return [...new Set([...Object.values(ENGINE_ACTIONS).flat(), ...ENGINE_ADMIN_ACTIONS])]
  return [...new Set(actions.flatMap(action => ENGINE_ACTIONS[action as KeyAction] ?? []))]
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

/**
 * Marks a key that a rotation has replaced. It works until its overlap ends,
 * and its expiry is that moment rather than one anybody chose, so it cannot be
 * rotated again.
 */
export const REPLACED_SCOPE = 'replaced'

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
  return key.scopes.filter(scope => !scope.startsWith(COLLECTION_SCOPE) && scope !== REPLACED_SCOPE)
}

export function isReplaced(key: Pick<ApiKeyRecord, 'scopes'>): boolean {
  return key.scopes.includes(REPLACED_SCOPE)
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

/** How many of the project's keys count toward `keys.maxPerProject`: the active ones, up to the key `upToId`. */
export function activeKeyCount(projectId: number, upToId?: number): number {
  const { type, id } = projectOwner(projectId)
  const [row] = run(
    `SELECT COUNT(*) AS held FROM api_keys WHERE owner_type = ? AND owner_id = ? AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > ?)${upToId === undefined ? '' : ' AND id <= ?'}`,
    [type, String(id), sqlDateTime(), ...(upToId === undefined ? [] : [upToId])],
  )
  return Number(row?.held ?? 0)
}

/** Refuses a key past `keys.maxPerProject`. With `madeId`, whether a key just made is within it. */
export async function requireRoomForKey(projectId: number, madeId?: number): Promise<void> {
  const max = config.searchhq.keys.maxPerProject
  if (madeId === undefined ? activeKeyCount(projectId) >= max : activeKeyCount(projectId, madeId) > max)
    throw new HttpError(409, `A project can have at most ${max} active keys. Revoke one first.`)
}

/** How many active keys of each type the team's projects have. */
export function activeKeysByProject(teamId: number): Map<number, Record<KeyType, number>> {
  // By the owners' ids rather than a join: ids are text here, and a cast on
  // this side of the comparison reads every key of every team.
  const rows = run(
    `SELECT owner_id, kind, scopes FROM api_keys
     WHERE owner_type = ? AND owner_id IN (SELECT CAST(id AS VARCHAR(255)) FROM projects WHERE team_id = ?) AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > ?)`,
    [projectOwner(0).type, teamId, sqlDateTime()],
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

/** The engine takes this many of each. */
const MAX_KEY_LIMITS = 100
/** What the engine takes for an origin, once it is written as a browser writes it. */
const ORIGIN_RE = /^https?:\/\/(?:\*\.)?[\w.:[\]-]+$/

/** An allowed origin as browsers send it, which is what the engine compares: no slash at the end, no usual port, in small letters. */
function checkedOrigin(origin: string): string {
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
  const written = parsed.origin.replace('://sub.', /^https?:\/\/\*\./i.test(origin) ? '://*.' : '://sub.')
  if (!ORIGIN_RE.test(written) || written.length > 255)
    throw new HttpError(422, `Allowed origin "${origin}" is not a valid URL origin.`)
  return written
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

  if (rules.allowedOrigins.length > MAX_KEY_LIMITS || rules.allowedIps.length > MAX_KEY_LIMITS)
    throw new HttpError(422, `A key can be limited to at most ${MAX_KEY_LIMITS} origins or IP addresses.`)
  const allowedOrigins = [...new Set(rules.type === 'search' ? rules.allowedOrigins.map(checkedOrigin) : [])]
  if (rules.type === 'search') {
    if (rules.allowedIps.length)
      throw new HttpError(422, 'IP restrictions are for admin and scoped keys; a search-only key is restricted by origin.')
  }
  else {
    if (rules.allowedOrigins.length)
      throw new HttpError(422, 'Origin restrictions are for search-only keys; admin and scoped keys are restricted by IP.')
    for (const ip of rules.allowedIps)
      validateIpOrCidr(ip)
  }

  return { ...rules, actions, collections, allowedOrigins }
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

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2}))?$/
const MAX_KEY_YEARS = 20

/** An `expires_at` from a request body: a date in the future, or null for none. */
export function expiryDate(raw: unknown): Date | null {
  if (raw === undefined || raw === null || raw === '')
    return null
  const day = typeof raw === 'string' ? ISO_DATE.exec(raw) : null
  const date = new Date(day ? String(raw) : Number.NaN)
  // JavaScript reads 31 February as 3 March.
  const real = day && new Date(Date.UTC(Number(day[1]), Number(day[2]) - 1, Number(day[3]))).getUTCDate() === Number(day[3])
  if (!real || Number.isNaN(date.getTime()) || date.getTime() <= Date.now() || date.getTime() > Date.now() + MAX_KEY_YEARS * 366 * 86_400_000)
    throw new HttpError(422, `expires_at must be a date in the future, at most ${MAX_KEY_YEARS} years away, such as 2030-01-31 or 2030-01-31T12:00:00Z.`)
  return date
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
    replaced: isReplaced(key),
    revokedAt: key.revokedAt,
    createdAt: key.createdAt,
  }
}
