import { Buffer } from 'node:buffer'
import process from 'node:process'
import { config } from '@stacksjs/config'
import { HttpError } from '@stacksjs/error-handling'
import PoolNamespace from '../Models/PoolNamespace'
import TeamBilling from '../Models/TeamBilling'

export type PoolTierId = keyof typeof config.searchhq.pool.tiers
export type StemLanguage = 'none' | 'en' | 'fr' | 'de' | 'es' | 'pt' | 'it' | 'nl'

const STEM_ALIASES: Record<string, StemLanguage> = {
  '': 'none',
  'none': 'none',
  'off': 'none',
  'en': 'en',
  'eng': 'en',
  'english': 'en',
  'fr': 'fr',
  'fra': 'fr',
  'french': 'fr',
  'de': 'de',
  'deu': 'de',
  'german': 'de',
  'es': 'es',
  'spa': 'es',
  'spanish': 'es',
  'pt': 'pt',
  'por': 'pt',
  'portuguese': 'pt',
  'it': 'it',
  'ita': 'it',
  'italian': 'it',
  'nl': 'nl',
  'nld': 'nl',
  'dutch': 'nl',
}

export function validateStemLanguage(raw: unknown): StemLanguage {
  if (raw === undefined || raw === null || raw === '')
    return 'none'
  const normalized = String(raw).trim().toLowerCase()
  const mapped = STEM_ALIASES[normalized]
  if (!mapped)
    throw new HttpError(422, `Unknown stemming language "${String(raw)}". Supported: none, en, fr, de, es, pt, it, nl.`)
  return mapped
}

function safeParseStemLanguage(raw: unknown): StemLanguage {
  if (raw === undefined || raw === null || raw === '')
    return 'none'
  const normalized = String(raw).trim().toLowerCase()
  return STEM_ALIASES[normalized] ?? 'none'
}

function stemFallbackToken(word: string, lang: StemLanguage): string {
  if (lang === 'none' || word.length < 4 || /\d/.test(word))
    return word
  if (lang === 'en') {
    const irregular: Record<string, string> = {
      running: 'run',
      ran: 'run',
      runs: 'run',
      studies: 'studi',
      studying: 'studi',
      studied: 'studi',
      connected: 'connect',
      connecting: 'connect',
      connection: 'connect',
      connections: 'connect',
    }
    if (irregular[word])
      return irregular[word]!
    if (word.endsWith('ies') && word.length > 4)
      return `${word.slice(0, -3)}i`
    if (word.endsWith('ing') && word.length > 5)
      return word.slice(0, -3).replace(/([bcdfghjklmnpqrstvwxz])\1$/, '$1')
    if (word.endsWith('ed') && word.length > 4)
      return word.slice(0, -2).replace(/([bcdfghjklmnpqrstvwxz])\1$/, '$1')
    if (word.endsWith('es') && word.length > 4)
      return word.slice(0, -2)
    if (word.endsWith('s') && !word.endsWith('ss') && word.length > 3)
      return word.slice(0, -1)
    return word
  }
  const suffixesByLang: Record<Exclude<StemLanguage, 'none' | 'en'>, string[]> = {
    fr: ['ement', 'ation', 'ations', 'ments', 'ment', 'euse', 'eux', 'er', 'ir', 'es', 's'],
    de: ['ungen', 'ung', 'heit', 'keit', 'lich', 'isch', 'ern', 'en', 'er', 'es', 'e', 's'],
    es: ['aciones', 'acion', 'mente', 'ando', 'iendo', 'ados', 'idos', 'es', 's'],
    pt: ['acoes', 'acao', 'mente', 'ando', 'endo', 'indo', 'ados', 'idos', 'es', 's'],
    it: ['azioni', 'azione', 'mente', 'ando', 'endo', 'ati', 'iti', 'e', 'i'],
    nl: ['heden', 'heid', 'ingen', 'ing', 'lijk', 'en', 's'],
  }
  for (const suffix of suffixesByLang[lang]) {
    if (word.endsWith(suffix) && word.length - suffix.length >= 3)
      return word.slice(0, -suffix.length)
  }
  return word
}

export interface PoolQuota {
  tier: PoolTierId
  maxCollections: number
  maxDocuments: number
  searchesPerSecond: number
}

export interface NamespaceUsage {
  name: string
  max_collections: number
  max_documents: number
  searches_per_second: number
  collections: number
  documents: number
  usage: {
    searches: number
    documents_put: number
    documents_deleted: number
    bytes_in: number
    limited: number
  }
}

export interface CollectionSchemaInput {
  name: string
  id?: string
  fields: string[]
  stem?: StemLanguage
  columns?: Array<{ name: string, type: 'int' | 'float' | 'keyword' | 'geo' }>
  vectors?: Array<{ name: string, dims: number, metric?: 'cosine' | 'dot' | 'l2', quantization?: 'int8' | 'binary' }>
}

export interface CollectionInfo {
  name: string
  documents: number
  segments: number
  fresh: number
  removed: number
  id: string
  fields: string[]
  stem: StemLanguage
  columns: Array<{ name: string, type: string }>
}

export interface SearchQueryInput {
  q?: string
  fields?: string[]
  filter?: string
  sort?: string
  facets?: string[]
  limit?: number
  offset?: number
  typos?: number
  vector?: { field: string, values: number[], k?: number }
  hybrid?: { field: string, values: number[], k?: number, rrf_k?: number }
}

export interface SearchResponse {
  found: number
  hits: Array<{ id: string, score: number, document: Record<string, unknown> }>
  facets?: Record<string, Array<{ value: string, count: number }>>
  took_ms: number
  partial?: boolean
}

export interface SynonymRule {
  id: string
  root?: string
  synonyms: string[]
}

export interface CurationRule {
  id: string
  rule: { query: string, match: 'exact' | 'contains' }
  includes?: Array<{ id: string, position: number }>
  excludes?: Array<{ id: string }>
}

export interface PoolRuntimeOverride {
  url: string
  adminKey: string
}

let runtimeOverride: PoolRuntimeOverride | null = null

export function configurePoolRuntime(override: PoolRuntimeOverride | null): void {
  runtimeOverride = override
}

export function getPoolRuntime(): PoolRuntimeOverride {
  if (runtimeOverride)
    return runtimeOverride
  return {
    url: String(config.searchhq.pool.url || '').replace(/\/+$/, ''),
    adminKey: String(config.searchhq.pool.adminKey || ''),
  }
}

/** Deterministic, engine-valid namespace identifier for a project. */
export function namespaceNameFor(teamId: number, projectSlug: string): string {
  const clean = projectSlug.toLowerCase().replace(/[^a-z0-9_-]/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'default'
  return `t${teamId}-${clean}`
}

export function resolveTierQuota(tier: string): PoolQuota {
  const tiers = config.searchhq.pool.tiers
  const key = (tier in tiers ? tier : 'free') as PoolTierId
  const spec = tiers[key]
  return {
    tier: key,
    maxCollections: spec.maxCollections,
    maxDocuments: spec.maxDocuments,
    searchesPerSecond: spec.searchesPerSecond,
  }
}

// ---------------------------------------------------------------------------
// In-process fallback engine (used when ZIG_SEARCH_POOL_URL is unset in dev/test,
// never in production: see `poolMode`)
// Mirrors zig-search's exact multi-tenant quotas, collections, docs, search,
// synonyms and curation rules so tests and local dev work out of the box.
// ---------------------------------------------------------------------------
interface MemCollection {
  schema: CollectionSchemaInput
  docs: Map<string, Record<string, unknown>>
  synonyms: Map<string, SynonymRule>
  curations: Map<string, CurationRule>
}

interface MemNamespace {
  name: string
  max_collections: number
  max_documents: number
  searches_per_second: number
  collections: Map<string, MemCollection>
  searches: number
  documents_put: number
  documents_deleted: number
  bytes_in: number
  limited: number
}

const memNamespaces = new Map<string, MemNamespace>()
const memKeys = new Map<string, { id: string, key: string, namespace: string, role: string, collections: string }>()

export function resetMemoryPool(): void {
  memNamespaces.clear()
  memKeys.clear()
}

function getMemNamespace(name: string): MemNamespace {
  const ns = memNamespaces.get(name)
  if (!ns)
    throw new HttpError(404, `Namespace "${name}" does not exist.`)
  return ns
}

function memDescribeNamespace(ns: MemNamespace): NamespaceUsage {
  let docs = 0
  for (const col of ns.collections.values())
    docs += col.docs.size
  return {
    name: ns.name,
    max_collections: ns.max_collections,
    max_documents: ns.max_documents,
    searches_per_second: ns.searches_per_second,
    collections: ns.collections.size,
    documents: docs,
    usage: {
      searches: ns.searches,
      documents_put: ns.documents_put,
      documents_deleted: ns.documents_deleted,
      bytes_in: ns.bytes_in,
      limited: ns.limited,
    },
  }
}

function cosineSim(a: number[], b: number[]): number {
  let dot = 0
  let na = 0
  let nb = 0
  const len = Math.min(a.length, b.length)
  for (let i = 0; i < len; i++) {
    dot += a[i]! * b[i]!
    na += a[i]! * a[i]!
    nb += b[i]! * b[i]!
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb)
  return denom > 0 ? dot / denom : 0
}

const VALID_COLUMN_TYPES = new Set(['int', 'float', 'keyword', 'geo'])
const VALID_VECTOR_METRICS = new Set(['cosine', 'dot', 'l2'])
const VALID_VECTOR_QUANTIZATIONS = new Set(['int8', 'binary'])
const ENGINE_FETCH_TIMEOUT_MS = 10_000

function boundedLevenshtein(a: string, b: string, maxDist: number): number {
  if (a === b)
    return 0
  if (Math.abs(a.length - b.length) > maxDist)
    return maxDist + 1

  const prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  const curr = Array.from({ length: b.length + 1 }, () => 0)

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i
    let rowMin = curr[0]!
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      const val = Math.min(
        prev[j]! + 1,
        curr[j - 1]! + 1,
        prev[j - 1]! + cost,
      )
      curr[j] = val
      if (val < rowMin)
        rowMin = val
    }
    if (rowMin > maxDist)
      return maxDist + 1
    for (let j = 0; j <= b.length; j++)
      prev[j] = curr[j]!
  }
  return prev[b.length]!
}

function parseFilterLiteral(raw: string): string {
  const trimmed = raw.trim()
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"'))
    || (trimmed.startsWith('\'') && trimmed.endsWith('\''))
  ) {
    return trimmed.slice(1, -1)
  }
  return trimmed
}

function evaluateFilter(doc: Record<string, unknown>, filterExpr: string): boolean {
  const clauses = filterExpr
    .split(/\s+(?:&&|AND)\s+/i)
    .map(c => c.trim())
    .filter(Boolean)

  for (const clause of clauses) {
    const match = clause.match(/^([a-zA-Z_][\w.-]*)\s*(==|!=|>=|<=|>|<|=)\s*(.+)$/)
    if (!match)
      continue
    const field = match[1]!
    const op = match[2]!
    const rhsRaw = parseFilterLiteral(match[3]!)
    const docVal = doc[field]

    if (docVal === undefined || docVal === null) {
      if (op === '!=')
        continue
      return false
    }

    const docNum = typeof docVal === 'number' ? docVal : Number(docVal)
    const rhsNum = Number(rhsRaw)
    const bothNumeric = rhsRaw !== '' && Number.isFinite(docNum) && Number.isFinite(rhsNum)

    if (op === '=' || op === '==') {
      const matched = bothNumeric
        ? docNum === rhsNum
        : String(docVal).toLowerCase() === rhsRaw.toLowerCase()
      if (!matched)
        return false
    }
    else if (op === '!=') {
      const matched = bothNumeric
        ? docNum !== rhsNum
        : String(docVal).toLowerCase() !== rhsRaw.toLowerCase()
      if (!matched)
        return false
    }
    else if (bothNumeric) {
      if (op === '>' && !(docNum > rhsNum))
        return false
      if (op === '>=' && !(docNum >= rhsNum))
        return false
      if (op === '<' && !(docNum < rhsNum))
        return false
      if (op === '<=' && !(docNum <= rhsNum))
        return false
    }
    else {
      const lhsStr = String(docVal).toLowerCase()
      const rhsStr = rhsRaw.toLowerCase()
      if (op === '>' && !(lhsStr > rhsStr))
        return false
      if (op === '>=' && !(lhsStr >= rhsStr))
        return false
      if (op === '<' && !(lhsStr < rhsStr))
        return false
      if (op === '<=' && !(lhsStr <= rhsStr))
        return false
    }
  }
  return true
}

function parseSortSpec(sortExpr?: string): Array<{ field: string, dir: 1 | -1 }> {
  if (!sortExpr || !sortExpr.trim())
    return []
  return sortExpr
    .split(',')
    .map(part => part.trim())
    .filter(Boolean)
    .map((part) => {
      const [field, rawDir] = part.split(':')
      const dir: 1 | -1 = rawDir?.trim().toLowerCase() === 'asc' ? 1 : -1
      return { field: field!.trim(), dir }
    })
    .filter(spec => spec.field.length > 0)
}

function compareSortValues(a: unknown, b: unknown, dir: 1 | -1): number {
  const aMissing = a === undefined || a === null
  const bMissing = b === undefined || b === null
  if (aMissing && bMissing)
    return 0
  if (aMissing)
    return 1
  if (bMissing)
    return -1

  const aNum = typeof a === 'number' ? a : Number(a)
  const bNum = typeof b === 'number' ? b : Number(b)
  if (Number.isFinite(aNum) && Number.isFinite(bNum) && String(a) !== '' && String(b) !== '') {
    if (aNum === bNum)
      return 0
    return aNum < bNum ? -dir : dir
  }

  const cmp = String(a).localeCompare(String(b), undefined, { sensitivity: 'base' })
  return cmp === 0 ? 0 : cmp * dir
}

function memSearch(ns: MemNamespace, collectionName: string, query: SearchQueryInput): SearchResponse {
  const started = performance.now()
  const col = ns.collections.get(collectionName)
  if (!col)
    throw new HttpError(404, `Collection "${collectionName}" not found.`)
  ns.searches++

  const stemLang: StemLanguage = col.schema.stem ?? 'none'
  const q = String(query.q ?? '').trim().toLowerCase()
  const rawTerms = q ? q.split(/\s+/).filter(Boolean) : []
  const expandedTerms = new Set<string>(rawTerms)
  if (stemLang !== 'none') {
    for (const t of rawTerms)
      expandedTerms.add(stemFallbackToken(t, stemLang))
  }
  for (const syn of col.synonyms.values()) {
    const group = [syn.root, ...syn.synonyms].filter(Boolean).map(s => String(s).toLowerCase())
    if (group.some(term => expandedTerms.has(term))) {
      for (const term of group)
        expandedTerms.add(term)
    }
  }

  const excluded = new Set<string>()
  const pinned = new Map<string, number>()
  for (const cur of col.curations.values()) {
    const target = cur.rule.query.toLowerCase()
    const matched = cur.rule.match === 'exact' ? q === target : q.includes(target)
    if (!matched)
      continue
    for (const ex of cur.excludes ?? [])
      excluded.add(ex.id)
    for (const inc of cur.includes ?? [])
      pinned.set(inc.id, inc.position)
  }

  const searchFields = query.fields?.length ? query.fields : col.schema.fields
  const vecReq = query.hybrid ?? query.vector
  const maxTypos = Math.max(0, Math.min(2, Number.isFinite(query.typos) ? Math.floor(query.typos!) : 0))
  const filterExpr = query.filter?.trim() || ''

  const candidates: Array<{
    id: string
    lexicalScore: number
    vectorScore: number
    document: Record<string, unknown>
  }> = []

  for (const [id, doc] of col.docs.entries()) {
    if (excluded.has(id))
      continue
    if (filterExpr && !evaluateFilter(doc, filterExpr))
      continue

    let lexicalScore = 0
    if (!q || q === '*') {
      lexicalScore = 1
    }
    else {
      const haystack = searchFields.map(f => String(doc[f] ?? '')).join(' ').toLowerCase()
      const docTokens = haystack.split(/[^a-z0-9\u00C0-\u024F]+/i).filter(Boolean)
      const stemmedTokens = stemLang !== 'none'
        ? new Set(docTokens.map(w => stemFallbackToken(w, stemLang)))
        : null
      for (const term of expandedTerms) {
        if (haystack.includes(term) || (stemmedTokens && stemmedTokens.has(stemFallbackToken(term, stemLang)))) {
          lexicalScore += 1
        }
        else if (maxTypos > 0 && term.length >= 3) {
          let bestDist = maxTypos + 1
          for (const token of docTokens) {
            const dist = boundedLevenshtein(term, token, maxTypos)
            if (dist < bestDist)
              bestDist = dist
            if (bestDist === 1)
              break
          }
          if (bestDist <= maxTypos)
            lexicalScore += Math.max(0.25, 1 - bestDist * 0.25)
        }
      }
    }

    let vectorScore = 0
    if (vecReq && Array.isArray(doc[vecReq.field])) {
      vectorScore = cosineSim(vecReq.values, doc[vecReq.field] as number[])
    }

    candidates.push({ id, lexicalScore, vectorScore, document: doc })
  }

  const scored: Array<{ id: string, score: number, document: Record<string, unknown> }> = []
  if (query.hybrid) {
    const rrfK = Math.max(1, Number.isFinite(query.hybrid.rrf_k) ? Number(query.hybrid.rrf_k) : 60)
    const lexRanks = new Map<string, number>()
    candidates
      .filter(c => c.lexicalScore > 0)
      .sort((a, b) => b.lexicalScore - a.lexicalScore)
      .forEach((c, idx) => lexRanks.set(c.id, idx + 1))

    const vecRanks = new Map<string, number>()
    candidates
      .filter(c => c.vectorScore > 0)
      .sort((a, b) => b.vectorScore - a.vectorScore)
      .forEach((c, idx) => vecRanks.set(c.id, idx + 1))

    for (const c of candidates) {
      const lr = lexRanks.get(c.id)
      const vr = vecRanks.get(c.id)
      const total = (lr ? 1 / (rrfK + lr) : 0) + (vr ? 1 / (rrfK + vr) : 0)
      if (pinned.has(c.id) || total > 0)
        scored.push({ id: c.id, score: Number(total.toFixed(6)), document: c.document })
    }
  }
  else {
    for (const c of candidates) {
      const total = query.vector ? c.vectorScore : c.lexicalScore
      if (pinned.has(c.id) || total > 0 || (!q && !vecReq))
        scored.push({ id: c.id, score: Number(total.toFixed(4)), document: c.document })
    }
  }

  const sortSpecs = parseSortSpec(query.sort)
  scored.sort((a, b) => {
    const pa = pinned.get(a.id) ?? Number.MAX_SAFE_INTEGER
    const pb = pinned.get(b.id) ?? Number.MAX_SAFE_INTEGER
    if (pa !== pb)
      return pa - pb
    for (const spec of sortSpecs) {
      const cmp = compareSortValues(a.document[spec.field], b.document[spec.field], spec.dir)
      if (cmp !== 0)
        return cmp
    }
    return b.score - a.score
  })

  const offset = Math.max(0, Number.isFinite(query.offset) ? Math.floor(query.offset!) : 0)
  const limit = Math.max(1, Math.min(100, Number.isFinite(query.limit) ? Math.floor(query.limit!) : 20))
  const facets: Record<string, Array<{ value: string, count: number }>> = {}
  for (const facetField of query.facets ?? []) {
    const counts = new Map<string, number>()
    for (const hit of scored) {
      const val = hit.document[facetField]
      if (val !== undefined && val !== null) {
        const key = String(val)
        counts.set(key, (counts.get(key) ?? 0) + 1)
      }
    }
    facets[facetField] = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([value, count]) => ({ value, count }))
  }

  return {
    found: scored.length,
    hits: scored.slice(offset, offset + limit),
    facets: Object.keys(facets).length ? facets : undefined,
    took_ms: Number((performance.now() - started).toFixed(2)),
  }
}

// ---------------------------------------------------------------------------
// HTTP transport to live zig-search node
// ---------------------------------------------------------------------------
async function engineFetch(path: string, init: RequestInit & { apiKey: string }): Promise<any> {
  const { url } = getPoolRuntime()
  const headers = new Headers(init.headers)
  headers.set('Authorization', `Bearer ${init.apiKey}`)
  if (!headers.has('Content-Type') && init.body !== undefined)
    headers.set('Content-Type', 'application/json')

  const res = await fetch(`${url}${path}`, {
    ...init,
    headers,
    signal: init.signal ?? AbortSignal.timeout(ENGINE_FETCH_TIMEOUT_MS),
  })
  const text = await res.text()
  let parsed: any = null
  try {
    parsed = text ? JSON.parse(text) : {}
  }
  catch {
    parsed = { raw: text }
  }
  if (!res.ok)
    throw engineError(res.status, parsed?.message || parsed?.error || `zig-search returned HTTP ${res.status}`)
  return parsed
}

/**
 * An engine failure as the API's caller should see it. A 401 or 403 means the
 * control plane's own engine key was refused, never that the caller's session
 * ended, so it is a 502 (a dashboard would otherwise sign the user out) with
 * none of the engine's wording. Engine 5xx are 502 too; other 4xx keep their
 * meaning (404, 409, 422, 429).
 */
export function engineError(status: number, message: string): HttpError {
  if (status === 401 || status === 403)
    return new HttpError(502, 'The search engine refused the request. Try again shortly.')
  if (status >= 400 && status < 500)
    return new HttpError(status, message)
  return new HttpError(502, message)
}

/**
 * - `live`: a zig-search pool is configured.
 * - `memory`: no pool, outside production: the in-process engine above.
 * - `unavailable`: no pool in production. The in-process engine would accept a
 *   customer's index and lose it at the next restart, so nothing is stored or
 *   searched until a pool is configured.
 */
export type PoolMode = 'live' | 'memory' | 'unavailable'

export function poolMode(): PoolMode {
  const { url, adminKey } = getPoolRuntime()
  if (url && adminKey)
    return 'live'
  return process.env.APP_ENV === 'production' ? 'unavailable' : 'memory'
}

/** Whether to talk to the live pool. Throws a 503 when there is none and production needs one. */
function isLivePool(): boolean {
  const mode = poolMode()
  if (mode === 'unavailable')
    throw new HttpError(503, 'Search is not available yet. Your projects and API keys are safe; try again later.')
  return mode === 'live'
}

export type PoolHealth = 'ok' | 'unreachable' | 'not_configured' | 'in_memory'

/** What `/api/health` says about the pool: asks the node itself, briefly. */
export async function poolHealth(timeoutMs = 2000): Promise<PoolHealth> {
  const mode = poolMode()
  if (mode !== 'live')
    return mode === 'memory' ? 'in_memory' : 'not_configured'
  try {
    const res = await fetch(`${getPoolRuntime().url}/health`, { signal: AbortSignal.timeout(timeoutMs) })
    await res.arrayBuffer()
    return res.ok ? 'ok' : 'unreachable'
  }
  catch {
    return 'unreachable'
  }
}

// ---------------------------------------------------------------------------
// Namespace lifecycle & quota sync
// ---------------------------------------------------------------------------
export async function resolveTeamPlanTier(teamId: number): Promise<PoolTierId> {
  const billing = await TeamBilling.where('team_id', teamId).first()
  const tier = String(billing?.planTier ?? 'free')
  return (tier in config.searchhq.pool.tiers ? tier : 'free') as PoolTierId
}

export async function provisionProjectNamespace(
  project: { id: unknown, team_id?: unknown, teamId?: unknown, slug: unknown },
  tierOverride?: PoolTierId,
) {
  const projectId = Number(project.id)
  const teamId = Number(project.team_id ?? project.teamId)
  const slug = String(project.slug)
  const tier = tierOverride ?? await resolveTeamPlanTier(teamId)
  const quota = resolveTierQuota(tier)

  const existing = await PoolNamespace.where('project_id', projectId).first()
  const nsName = existing ? String(existing.namespace) : namespaceNameFor(teamId, slug)

  let engineKeyId = existing?.engineKeyId ? String(existing.engineKeyId) : ''
  let engineAdminKey = existing?.engineAdminKey ? String(existing.engineAdminKey) : ''

  if (isLivePool()) {
    const { adminKey } = getPoolRuntime()
    await engineFetch(`/v1/namespaces/${encodeURIComponent(nsName)}`, {
      method: 'PUT',
      apiKey: adminKey,
      body: JSON.stringify({
        max_collections: quota.maxCollections,
        max_documents: quota.maxDocuments,
        searches_per_second: quota.searchesPerSecond,
      }),
    })
    if (!engineAdminKey) {
      const created = await engineFetch('/v1/keys', {
        method: 'POST',
        apiKey: adminKey,
        body: JSON.stringify({
          namespace: nsName,
          role: 'admin',
          collections: '*',
          searches_per_second: quota.searchesPerSecond,
          description: `searchhq control-plane admin key for ${nsName}`,
        }),
      })
      engineKeyId = String(created.id ?? '')
      engineAdminKey = String(created.key ?? '')
    }
  }
  else {
    const cur = memNamespaces.get(nsName)
    if (cur) {
      cur.max_collections = quota.maxCollections
      cur.max_documents = quota.maxDocuments
      cur.searches_per_second = quota.searchesPerSecond
    }
    else {
      memNamespaces.set(nsName, {
        name: nsName,
        max_collections: quota.maxCollections,
        max_documents: quota.maxDocuments,
        searches_per_second: quota.searchesPerSecond,
        collections: new Map(),
        searches: 0,
        documents_put: 0,
        documents_deleted: 0,
        bytes_in: 0,
        limited: 0,
      })
    }
    if (!engineAdminKey) {
      engineKeyId = `mem_${nsName}`
      engineAdminKey = `zs_mem_${nsName}`
      memKeys.set(engineKeyId, { id: engineKeyId, key: engineAdminKey, namespace: nsName, role: 'admin', collections: '*' })
    }
  }

  const now = new Date().toISOString()
  if (existing) {
    await existing.update({
      planTier: quota.tier,
      maxCollections: quota.maxCollections,
      maxDocuments: quota.maxDocuments,
      searchesPerSecond: quota.searchesPerSecond,
      engineKeyId: engineKeyId || existing.engineKeyId,
      engineAdminKey: engineAdminKey || existing.engineAdminKey,
      status: 'provisioned',
      lastSyncedAt: now,
    })
    return (await PoolNamespace.find(existing.id))!
  }

  return await PoolNamespace.create({
    project_id: projectId,
    team_id: teamId,
    namespace: nsName,
    planTier: quota.tier,
    maxCollections: quota.maxCollections,
    maxDocuments: quota.maxDocuments,
    searchesPerSecond: quota.searchesPerSecond,
    engineKeyId,
    engineAdminKey,
    status: 'provisioned',
    lastSyncedAt: now,
  })
}

export async function ensureProjectNamespace(project: { id: unknown, team_id?: unknown, teamId?: unknown, slug: unknown }) {
  const existing = await PoolNamespace.where('project_id', Number(project.id)).first()
  if (existing) {
    if (!isLivePool() && !memNamespaces.has(String(existing.namespace))) {
      memNamespaces.set(String(existing.namespace), {
        name: String(existing.namespace),
        max_collections: Number(existing.maxCollections),
        max_documents: Number(existing.maxDocuments),
        searches_per_second: Number(existing.searchesPerSecond),
        collections: new Map(),
        searches: 0,
        documents_put: 0,
        documents_deleted: 0,
        bytes_in: 0,
        limited: 0,
      })
    }
    return existing
  }
  return await provisionProjectNamespace(project)
}

/**
 * Lock an archived project out of its namespace by revoking the namespace's
 * engine admin key, the only key the control plane uses for it. Its quotas are
 * left alone: on the engine a limit of 0 means unlimited, not none. An engine
 * failure throws, so the row never says "suspended" while the key still works.
 */
export async function suspendProjectNamespace(project: { id: unknown, team_id?: unknown, teamId?: unknown, slug: unknown }) {
  const existing = await PoolNamespace.where('project_id', Number(project.id)).first()
  if (!existing)
    return null
  const keyId = String(existing.engineKeyId ?? '')
  if (keyId) {
    if (isLivePool()) {
      const { adminKey } = getPoolRuntime()
      try {
        await engineFetch(`/v1/keys/${encodeURIComponent(keyId)}`, { method: 'DELETE', apiKey: adminKey })
      }
      catch (error) {
        // Already gone is what we wanted.
        if (!(error instanceof HttpError && error.status === 404))
          throw error
      }
    }
    else {
      memKeys.delete(keyId)
    }
  }
  await existing.update({ status: 'suspended', engineKeyId: '', engineAdminKey: '', lastSyncedAt: new Date().toISOString() })
  return existing
}

/**
 * The engine's lifetime search counter for a namespace, read without creating
 * it. Null when the engine does not have the namespace.
 */
export async function namespaceSearchCount(namespace: string): Promise<number | null> {
  if (isLivePool()) {
    const { adminKey } = getPoolRuntime()
    try {
      const described = await engineFetch(`/v1/namespaces/${encodeURIComponent(namespace)}`, { method: 'GET', apiKey: adminKey })
      return Number(described?.usage?.searches ?? 0)
    }
    catch (error) {
      if (error instanceof HttpError && error.status === 404)
        return null
      throw error
    }
  }
  const ns = memNamespaces.get(namespace)
  return ns ? ns.searches : null
}

export async function getNamespaceUsage(project: { id: unknown, team_id?: unknown, teamId?: unknown, slug: unknown }): Promise<NamespaceUsage> {
  const record = await ensureProjectNamespace(project)
  const nsName = String(record.namespace)
  if (isLivePool()) {
    const { adminKey } = getPoolRuntime()
    return await engineFetch(`/v1/namespaces/${encodeURIComponent(nsName)}`, {
      method: 'GET',
      apiKey: adminKey,
    })
  }
  return memDescribeNamespace(getMemNamespace(nsName))
}

// ---------------------------------------------------------------------------
// Namespace-scoped search operations (S4 Dashboard & API)
// ---------------------------------------------------------------------------
async function projectEngineKey(project: { id: unknown, team_id?: unknown, teamId?: unknown, slug: unknown }): Promise<{ namespace: string, key: string }> {
  const record = await ensureProjectNamespace(project)
  // An archived project's key was revoked; only RestoreProjectAction re-issues one.
  if (record.status === 'suspended')
    throw new HttpError(409, 'This project is archived. Restore it to use its search data.')
  let key = String(record.engineAdminKey || '')
  if (isLivePool() && (!key || key.startsWith('zs_mem_'))) {
    const provisioned = await provisionProjectNamespace(project)
    key = String(provisioned.engineAdminKey || '')
  }
  return { namespace: String(record.namespace), key }
}

export async function listCollections(project: { id: unknown, team_id?: unknown, teamId?: unknown, slug: unknown }): Promise<CollectionInfo[]> {
  const { namespace, key } = await projectEngineKey(project)
  if (isLivePool()) {
    const res = await engineFetch('/v1/collections', { method: 'GET', apiKey: key })
    const raw = Array.isArray(res.collections) ? res.collections : []
    return raw.map((c: any) => ({
      ...c,
      stem: safeParseStemLanguage(c?.text?.stem ?? c?.stem ?? 'none'),
    }))
  }
  const ns = getMemNamespace(namespace)
  return [...ns.collections.values()].map(c => ({
    name: c.schema.name,
    documents: c.docs.size,
    segments: c.docs.size > 0 ? 1 : 0,
    fresh: c.docs.size,
    removed: 0,
    id: c.schema.id ?? 'id',
    fields: c.schema.fields,
    stem: c.schema.stem ?? 'none',
    columns: c.schema.columns ?? [],
  }))
}

export async function createCollection(
  project: { id: unknown, team_id?: unknown, teamId?: unknown, slug: unknown },
  input: CollectionSchemaInput,
): Promise<{ name: string }> {
  if (!/^[\w.-]{1,128}$/.test(input.name))
    throw new HttpError(422, 'Collection name must contain only letters, digits, "_", "-" or ".".')
  const normalizedFields = (input.fields ?? []).map(f => String(f ?? '').trim()).filter(Boolean)
  if (!normalizedFields.length)
    throw new HttpError(422, 'A collection needs at least one searchable text field.')
  const stem = validateStemLanguage(input.stem)

  for (const col of input.columns ?? []) {
    if (!col || !/^[a-zA-Z_][\w.-]{0,63}$/.test(String(col.name ?? '')))
      throw new HttpError(422, `Invalid column name "${String(col?.name ?? '')}".`)
    if (!VALID_COLUMN_TYPES.has(String(col.type ?? '')))
      throw new HttpError(422, `Invalid column type "${String(col.type ?? '')}". Supported: int, float, keyword, geo.`)
  }
  for (const vec of input.vectors ?? []) {
    if (!vec || !/^[a-zA-Z_][\w.-]{0,63}$/.test(String(vec.name ?? '')))
      throw new HttpError(422, `Invalid vector field name "${String(vec?.name ?? '')}".`)
    if (!Number.isInteger(vec.dims) || vec.dims < 1 || vec.dims > 4096)
      throw new HttpError(422, `Vector field "${vec.name}" dims must be an integer between 1 and 4096.`)
    if (vec.metric && !VALID_VECTOR_METRICS.has(vec.metric))
      throw new HttpError(422, `Invalid vector metric "${vec.metric}". Supported: cosine, dot, l2.`)
    if (vec.quantization && !VALID_VECTOR_QUANTIZATIONS.has(vec.quantization))
      throw new HttpError(422, `Invalid vector quantization "${vec.quantization}". Supported: int8, binary.`)
  }

  const { namespace, key } = await projectEngineKey(project)
  if (isLivePool()) {
    return await engineFetch(`/v1/collections/${encodeURIComponent(input.name)}`, {
      method: 'PUT',
      apiKey: key,
      body: JSON.stringify({
        id: input.id ?? 'id',
        fields: normalizedFields,
        ...(stem !== 'none' ? { text: { stem } } : {}),
        columns: input.columns ?? [],
        vectors: input.vectors ?? [],
      }),
    })
  }
  const ns = getMemNamespace(namespace)
  if (ns.collections.has(input.name))
    throw new HttpError(409, `Collection "${input.name}" already exists.`)
  if (ns.max_collections > 0 && ns.collections.size >= ns.max_collections)
    throw new HttpError(429, `Collection quota (${ns.max_collections}) exceeded for namespace "${namespace}".`)
  ns.collections.set(input.name, {
    schema: { ...input, fields: normalizedFields, id: input.id ?? 'id', stem, columns: input.columns ?? [], vectors: input.vectors ?? [] },
    docs: new Map(),
    synonyms: new Map(),
    curations: new Map(),
  })
  return { name: input.name }
}

export async function deleteCollection(
  project: { id: unknown, team_id?: unknown, teamId?: unknown, slug: unknown },
  name: string,
): Promise<{ dropped: boolean }> {
  const { namespace, key } = await projectEngineKey(project)
  if (isLivePool())
    return await engineFetch(`/v1/collections/${encodeURIComponent(name)}`, { method: 'DELETE', apiKey: key })
  const ns = getMemNamespace(namespace)
  if (!ns.collections.delete(name))
    throw new HttpError(404, `Collection "${name}" not found.`)
  return { dropped: true }
}

export async function upsertDocuments(
  project: { id: unknown, team_id?: unknown, teamId?: unknown, slug: unknown },
  collection: string,
  documents: Array<Record<string, unknown>>,
): Promise<{ put: number, failed: number }> {
  if (!documents.length)
    return { put: 0, failed: 0 }
  const { namespace, key } = await projectEngineKey(project)
  const ndjson = `${documents.map(doc => JSON.stringify(doc)).join('\n')}\n`

  if (isLivePool()) {
    return await engineFetch(`/v1/collections/${encodeURIComponent(collection)}/documents`, {
      method: 'POST',
      apiKey: key,
      headers: { 'Content-Type': 'application/x-ndjson' },
      body: ndjson,
    })
  }
  const ns = getMemNamespace(namespace)
  const col = ns.collections.get(collection)
  if (!col)
    throw new HttpError(404, `Collection "${collection}" not found.`)

  let totalDocs = 0
  for (const c of ns.collections.values())
    totalDocs += c.docs.size

  const idField = col.schema.id ?? 'id'
  let put = 0
  let failed = 0
  for (const doc of documents) {
    const rawId = doc[idField]
    if (rawId === undefined || rawId === null || String(rawId) === '') {
      failed++
      continue
    }
    const id = String(rawId)
    const isNew = !col.docs.has(id)
    if (isNew && ns.max_documents > 0 && totalDocs >= ns.max_documents) {
      failed++
      continue
    }
    col.docs.set(id, { ...doc, [idField]: id })
    if (isNew)
      totalDocs++
    put++
  }
  ns.documents_put += put
  ns.bytes_in += Buffer.byteLength(ndjson, 'utf8')
  return { put, failed }
}

export async function listDocuments(
  project: { id: unknown, team_id?: unknown, teamId?: unknown, slug: unknown },
  collection: string,
  limit = 20,
  after = '',
): Promise<{ documents: Array<Record<string, unknown>>, next?: string }> {
  const { namespace, key } = await projectEngineKey(project)
  if (isLivePool()) {
    const qs = new URLSearchParams({ limit: String(limit) })
    if (after)
      qs.set('after', after)
    const { url } = getPoolRuntime()
    const res = await fetch(`${url}/v1/collections/${encodeURIComponent(collection)}/documents?${qs.toString()}`, {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(ENGINE_FETCH_TIMEOUT_MS),
    })
    if (!res.ok)
      throw engineError(res.status, `Could not list documents from "${collection}".`)
    const text = await res.text()
    const documents = text.split('\n').map(l => l.trim()).filter(Boolean).map(l => JSON.parse(l))
    const next = res.headers.get('x-next') ?? undefined
    return { documents, next }
  }
  const ns = getMemNamespace(namespace)
  const col = ns.collections.get(collection)
  if (!col)
    throw new HttpError(404, `Collection "${collection}" not found.`)
  const ids = [...col.docs.keys()].sort()
  const start = after ? ids.findIndex(id => id > after) : 0
  const slice = start < 0 ? [] : ids.slice(start, start + limit)
  const documents = slice.map(id => col.docs.get(id)!)
  const next = slice.length === limit && start + limit < ids.length ? slice[slice.length - 1] : undefined
  return { documents, next }
}

export async function deleteDocument(
  project: { id: unknown, team_id?: unknown, teamId?: unknown, slug: unknown },
  collection: string,
  docId: string,
): Promise<{ deleted: boolean }> {
  const { namespace, key } = await projectEngineKey(project)
  if (isLivePool()) {
    await engineFetch(`/v1/collections/${encodeURIComponent(collection)}/documents/${encodeURIComponent(docId)}`, {
      method: 'DELETE',
      apiKey: key,
    })
    return { deleted: true }
  }
  const ns = getMemNamespace(namespace)
  const col = ns.collections.get(collection)
  if (!col)
    throw new HttpError(404, `Collection "${collection}" not found.`)
  const deleted = col.docs.delete(docId)
  if (deleted)
    ns.documents_deleted++
  return { deleted }
}

export async function searchCollection(
  project: { id: unknown, team_id?: unknown, teamId?: unknown, slug: unknown },
  collection: string,
  query: SearchQueryInput,
): Promise<SearchResponse> {
  const { namespace, key } = await projectEngineKey(project)
  if (isLivePool()) {
    const started = performance.now()
    const payload: Record<string, unknown> = {
      q: query.q ?? '',
      limit: query.limit ?? 20,
      offset: query.offset ?? 0,
    }
    if (query.fields?.length)
      payload.fields = query.fields
    if (query.filter)
      payload.filter = query.filter
    if (query.sort)
      payload.sort = query.sort
    if (query.facets?.length)
      payload.facets = query.facets
    if (query.typos !== undefined)
      payload.typos = query.typos
    if (query.vector)
      payload.vector = query.vector
    if (query.hybrid)
      payload.hybrid = query.hybrid

    const res = await engineFetch(`/v1/collections/${encodeURIComponent(collection)}/search`, {
      method: 'POST',
      apiKey: key,
      body: JSON.stringify(payload),
    })
    return {
      found: Number(res.found ?? 0),
      hits: Array.isArray(res.hits) ? res.hits : [],
      facets: res.facets,
      took_ms: Number(res.took_ms ?? (performance.now() - started).toFixed(2)),
      partial: Boolean(res.partial),
    }
  }
  return memSearch(getMemNamespace(namespace), collection, query)
}

export async function listSynonyms(
  project: { id: unknown, team_id?: unknown, teamId?: unknown, slug: unknown },
  collection: string,
): Promise<SynonymRule[]> {
  const { namespace, key } = await projectEngineKey(project)
  if (isLivePool()) {
    const res = await engineFetch(`/collections/${encodeURIComponent(collection)}/synonyms`, { method: 'GET', apiKey: key })
    return Array.isArray(res.synonyms) ? res.synonyms : []
  }
  const col = getMemNamespace(namespace).collections.get(collection)
  if (!col)
    throw new HttpError(404, `Collection "${collection}" not found.`)
  return [...col.synonyms.values()]
}

export async function upsertSynonym(
  project: { id: unknown, team_id?: unknown, teamId?: unknown, slug: unknown },
  collection: string,
  rule: SynonymRule,
): Promise<SynonymRule> {
  if (!rule.id || !rule.synonyms?.length)
    throw new HttpError(422, 'A synonym rule requires an id and at least one synonym term.')
  const { namespace, key } = await projectEngineKey(project)
  if (isLivePool()) {
    await engineFetch(`/collections/${encodeURIComponent(collection)}/synonyms/${encodeURIComponent(rule.id)}`, {
      method: 'PUT',
      apiKey: key,
      body: JSON.stringify(rule),
    })
    return rule
  }
  const col = getMemNamespace(namespace).collections.get(collection)
  if (!col)
    throw new HttpError(404, `Collection "${collection}" not found.`)
  col.synonyms.set(rule.id, rule)
  return rule
}

export async function deleteSynonym(
  project: { id: unknown, team_id?: unknown, teamId?: unknown, slug: unknown },
  collection: string,
  id: string,
): Promise<{ id: string }> {
  const { namespace, key } = await projectEngineKey(project)
  if (isLivePool()) {
    await engineFetch(`/collections/${encodeURIComponent(collection)}/synonyms/${encodeURIComponent(id)}`, { method: 'DELETE', apiKey: key })
    return { id }
  }
  const col = getMemNamespace(namespace).collections.get(collection)
  if (!col)
    throw new HttpError(404, `Collection "${collection}" not found.`)
  col.synonyms.delete(id)
  return { id }
}

export async function listCurations(
  project: { id: unknown, team_id?: unknown, teamId?: unknown, slug: unknown },
  collection: string,
): Promise<CurationRule[]> {
  const { namespace, key } = await projectEngineKey(project)
  if (isLivePool()) {
    const res = await engineFetch(`/collections/${encodeURIComponent(collection)}/overrides`, { method: 'GET', apiKey: key })
    return Array.isArray(res.overrides) ? res.overrides : []
  }
  const col = getMemNamespace(namespace).collections.get(collection)
  if (!col)
    throw new HttpError(404, `Collection "${collection}" not found.`)
  return [...col.curations.values()]
}

export async function upsertCuration(
  project: { id: unknown, team_id?: unknown, teamId?: unknown, slug: unknown },
  collection: string,
  rule: CurationRule,
): Promise<CurationRule> {
  if (!rule.id || !rule.rule?.query)
    throw new HttpError(422, 'A curation rule requires an id and a rule query.')
  const { namespace, key } = await projectEngineKey(project)
  if (isLivePool()) {
    await engineFetch(`/collections/${encodeURIComponent(collection)}/overrides/${encodeURIComponent(rule.id)}`, {
      method: 'PUT',
      apiKey: key,
      body: JSON.stringify(rule),
    })
    return rule
  }
  const col = getMemNamespace(namespace).collections.get(collection)
  if (!col)
    throw new HttpError(404, `Collection "${collection}" not found.`)
  col.curations.set(rule.id, rule)
  return rule
}

export async function deleteCuration(
  project: { id: unknown, team_id?: unknown, teamId?: unknown, slug: unknown },
  collection: string,
  id: string,
): Promise<{ id: string }> {
  const { namespace, key } = await projectEngineKey(project)
  if (isLivePool()) {
    await engineFetch(`/collections/${encodeURIComponent(collection)}/overrides/${encodeURIComponent(id)}`, { method: 'DELETE', apiKey: key })
    return { id }
  }
  const col = getMemNamespace(namespace).collections.get(collection)
  if (!col)
    throw new HttpError(404, `Collection "${collection}" not found.`)
  col.curations.delete(id)
  return { id }
}

export async function snapshotCollection(
  project: { id: unknown, team_id?: unknown, teamId?: unknown, slug: unknown },
  collection: string,
  targetPath: string,
): Promise<{ path: string, files: Array<{ name: string, size: number, sha256: string }> }> {
  const { namespace, key } = await projectEngineKey(project)
  if (isLivePool()) {
    return await engineFetch(`/v1/collections/${encodeURIComponent(collection)}/snapshot`, {
      method: 'POST',
      apiKey: key,
      body: JSON.stringify({ path: targetPath }),
    })
  }
  const col = getMemNamespace(namespace).collections.get(collection)
  if (!col)
    throw new HttpError(404, `Collection "${collection}" not found.`)
  return { path: targetPath, files: [{ name: 'MANIFEST', size: col.docs.size * 64, sha256: '0'.repeat(64) }] }
}
