export type SearchProtocol = 'auto' | 'native' | 'typesense' | 'meilisearch' | 'demo'

export interface SearchItem {
  id: string
  title: string
  subtitle?: string
  category?: string
  href?: string
  keywords?: string
  badges?: string[]
  source?: 'local' | 'live'
  /** The title and subtitle with the engine's own matches between MARK_START and MARK_END, where it marked any. */
  titleMarks?: string
  subtitleMarks?: string
}

/** A value somebody narrowed the results to. */
export interface FacetChoice {
  field: string
  value: string
}

/** How many results have each value of a field, the most common first. */
export interface FacetCount {
  field: string
  values: Array<{ value: string, count: number }>
}

export interface SearchQueryOptions {
  endpoint: string
  collection?: string
  apiKey?: string
  protocol?: string
  query: string
  limit?: number
  /** The demo endpoint only: on the engine, stemming is a setting of the collection. */
  stem?: string
  typos?: number
  queryBy?: string
  titleField?: string
  subtitleField?: string
  urlField?: string
  categoryField?: string
  /** Applied to every search, written the way the protocol writes filters. */
  filter?: string
  /** The fields to count values of. */
  facets?: string[]
  chosen?: FacetChoice[]
  signal?: AbortSignal
}

/** A search the endpoint refused, or that never reached it: then there is no status. */
export class SearchError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message)
  }
}

export interface SearchQueryResult {
  hits: SearchItem[]
  found: number
  tookMs: number
  facets: FacetCount[]
}

export function parseItems(raw: unknown): SearchItem[] {
  if (Array.isArray(raw))
    return raw.filter(isRecord).map(normalizeLocalItem)
  if (typeof raw !== 'string')
    return []
  const trimmed = raw.trim()
  if (!trimmed)
    return []
  try {
    const decoded = trimmed.startsWith('%5B') || trimmed.startsWith('%7B') ? decodeURIComponent(trimmed) : trimmed
    const parsed = JSON.parse(decoded)
    return Array.isArray(parsed) ? parsed.filter(isRecord).map(normalizeLocalItem) : []
  }
  catch {
    return []
  }
}

export function parseSuggestions(raw: unknown): string[] {
  if (Array.isArray(raw))
    return raw.map(v => String(v).trim()).filter(Boolean)
  if (typeof raw !== 'string')
    return []
  return raw.split(',').map(v => v.trim()).filter(Boolean)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function normalizeLocalItem(record: Record<string, unknown>, idx: number): SearchItem {
  return {
    id: String(record.id ?? `local-${idx}`),
    title: String(record.title ?? record.name ?? ''),
    subtitle: record.subtitle ? String(record.subtitle) : record.description ? String(record.description) : undefined,
    category: record.category ? String(record.category) : undefined,
    href: record.href ? String(record.href) : record.url ? String(record.url) : undefined,
    keywords: record.keywords ? String(record.keywords) : undefined,
    badges: Array.isArray(record.badges) ? record.badges.map(String) : undefined,
    source: 'local',
  }
}

export function filterLocalItems(items: SearchItem[], query: string, limit = 8): SearchItem[] {
  const q = query.trim().toLowerCase()
  if (!q)
    return items.slice(0, limit)
  const parts = q.split(/\s+/).filter(Boolean)
  const scored: Array<{ item: SearchItem, score: number }> = []
  for (const item of items) {
    const title = item.title.toLowerCase()
    const hay = `${title} ${item.subtitle ?? ''} ${item.category ?? ''} ${item.keywords ?? ''}`.toLowerCase()
    if (!parts.every(part => hay.includes(part)))
      continue
    let score = 1
    if (title === q)
      score += 20
    else if (title.startsWith(q))
      score += 12
    else if (title.includes(q))
      score += 6
    // A word in the name says more than one somewhere in the text.
    else if (parts.every(part => title.includes(part)))
      score += 4
    else if (parts.some(part => title.includes(part)))
      score += 2
    else if (parts.every(part => item.subtitle?.toLowerCase().includes(part)))
      score += 1
    scored.push({ item, score })
  }
  scored.sort((a, b) => b.score - a.score)
  return scored.slice(0, limit).map(entry => entry.item)
}

export function resolveProtocol(endpoint: string, protocol?: string): 'native' | 'typesense' | 'meilisearch' | 'demo' {
  const explicit = String(protocol || 'auto').toLowerCase()
  if (explicit === 'native' || explicit === 'typesense' || explicit === 'meilisearch' || explicit === 'demo')
    return explicit
  if (endpoint.includes('/api/demo/search'))
    return 'demo'
  if (endpoint.includes('/indexes/'))
    return 'meilisearch'
  if (endpoint.includes('/collections/') && endpoint.includes('/documents/search'))
    return 'typesense'
  return 'native'
}

/**
 * Whether a result may link here: this site, or any http(s) page written out in
 * full. Resolved the way a browser does it, so `/\\evil.com` and `//evil.com`,
 * which look like paths but leave the site, are refused.
 */
export function isSafeUrl(url?: string): boolean {
  const trimmed = url?.trim()
  if (!trimmed)
    return false
  const base = globalThis.location?.href ?? 'https://site.invalid/'
  try {
    const target = new URL(trimmed, base)
    if (target.protocol !== 'http:' && target.protocol !== 'https:')
      return false
    return /^https?:\/\//i.test(trimmed) || target.origin === new URL(base).origin
  }
  catch {
    return false
  }
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/**
 * Safely escape HTML and wrap matched query tokens in `<mark class="shq-mark">`.
 * Returns escaped HTML safe for `{!! ... !!}` rendering inside Shadow DOM.
 */
export function highlightText(text: string, query: string): string {
  const tokens = String(query || '')
    .split(/\s+/)
    .filter(token => token.length >= 2)
    .slice(0, 5)
    .sort((a, b) => b.length - a.length)
    .map(token => token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  if (!tokens.length)
    return escapeHtml(String(text || ''))
  // Split before escaping: "amp" must not match inside an escaped "&amp;".
  return String(text || '')
    .split(new RegExp(`(${tokens.join('|')})`, 'gi'))
    .map((part, at) => at % 2 ? `<mark class="shq-mark">${escapeHtml(part)}</mark>` : escapeHtml(part))
    .join('')
}

// Private-use characters, which text does not have: the engine puts them where
// a match is, and the text around them is escaped before they become markup.
const MARK_START = '\uE000'
const MARK_END = '\uE001'

/** Text the engine marked, as escaped HTML. It knows of matches the query's letters do not show, such as a stem or a corrected typo. */
export function markedHtml(text: string): string {
  const [before = '', ...rest] = text.split(MARK_START)
  return escapeHtml(before) + rest.map((part) => {
    const [match = '', after = ''] = part.split(MARK_END)
    return `<mark class="shq-mark">${escapeHtml(match)}</mark>${escapeHtml(after)}`
  }).join('')
}

export function loadRecentQueries(storageKey: string): string[] {
  try {
    const raw = globalThis.localStorage?.getItem(storageKey)
    if (!raw)
      return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string' && v.trim().length > 0).slice(0, 4) : []
  }
  catch {
    return []
  }
}

export function saveRecentQuery(storageKey: string, query: string): string[] {
  const trimmed = query.trim()
  if (trimmed.length < 2)
    return loadRecentQueries(storageKey)
  const existing = loadRecentQueries(storageKey).filter(q => q.toLowerCase() !== trimmed.toLowerCase())
  const next = [trimmed, ...existing].slice(0, 4)
  try {
    globalThis.localStorage?.setItem(storageKey, JSON.stringify(next))
  }
  catch {}
  return next
}

export function clearRecentQueries(storageKey: string): void {
  try {
    globalThis.localStorage?.removeItem(storageKey)
  }
  catch {}
}

export function detectHostDarkMode(theme?: string): 'light' | 'dark' {
  const explicit = String(theme || 'auto').toLowerCase()
  if (explicit === 'dark' || explicit === 'light')
    return explicit
  const doc = globalThis.document
  if (doc?.documentElement) {
    if (doc.documentElement.classList.contains('dark'))
      return 'dark'
    if (doc.documentElement.getAttribute('data-theme') === 'dark')
      return 'dark'
    if (doc.documentElement.classList.contains('light') || doc.documentElement.getAttribute('data-theme') === 'light')
      return 'light'
    if (typeof globalThis.getComputedStyle === 'function') {
      const scheme = globalThis.getComputedStyle(doc.documentElement).colorScheme?.trim().toLowerCase()
      if (scheme === 'light')
        return 'light'
      if (scheme === 'dark')
        return 'dark'
    }
  }
  if (typeof globalThis.matchMedia === 'function' && globalThis.matchMedia('(prefers-color-scheme: dark)').matches)
    return 'dark'
  return 'light'
}

/** The first of these fields that has text. */
function fieldWithText(doc: Record<string, unknown>, field: string, fallbacks: string[]): string {
  return [field, ...fallbacks].find((key) => {
    const value = doc[key]
    return typeof value === 'string' && value.trim() !== ''
  }) ?? ''
}

function readField(doc: Record<string, unknown>, field: string, fallbacks: string[]): string {
  return String(doc[fieldWithText(doc, field, fallbacks)] ?? '').trim()
}

/** A field as the engine marked it, or nothing when it marked nothing there. */
function readMarks(row: Record<string, unknown>, field: string): string | undefined {
  const typesense = isRecord(row.highlight) ? row.highlight[field] : undefined
  const marked = isRecord(typesense) ? typesense.value : isRecord(row._formatted) ? row._formatted[field] : undefined
  return typeof marked === 'string' && marked.includes(MARK_START) ? marked.trim() : undefined
}

const SEARCH_PATHS = {
  native: (collection: string) => `/v1/collections/${collection}/search`,
  typesense: (collection: string) => `/collections/${collection}/documents/search`,
  meilisearch: (collection: string) => `/indexes/${collection}/search`,
}
const FULL_SEARCH_PATH = /\/(?:v1\/collections\/[^/]+\/search|collections\/[^/]+\/documents\/search|indexes\/[^/]+\/search)$/

/** The address to search: a host gets the protocol's path, a full search address is used as it is. */
export function searchUrl(endpoint: string, protocol: keyof typeof SEARCH_PATHS, collection: string): string {
  const base = endpoint.trim().replace(/\/+$/, '')
  return FULL_SEARCH_PATH.test(base) ? base : `${base}${SEARCH_PATHS[protocol](encodeURIComponent(collection))}`
}

/**
 * A value as the native and Meilisearch filters take it. The engine refuses a
 * quoted number for a number column, and takes a bare one for a text column
 * too. Only a number written the usual way is one: `007` is text.
 */
export function filterValue(value: string): string {
  return /^-?\d+(?:\.\d+)?$/.test(value) && String(Number(value)) === value ? value : `"${value.replace(/["\\]/g, '\\$&')}"`
}

/**
 * The page's own filter and one for each field the visitor chose values of.
 * All must hold; of several values of one field, any will do.
 */
export function filtersFor(protocol: keyof typeof SEARCH_PATHS, filter = '', chosen: FacetChoice[] = []): string[] {
  const own = filter.trim()
  const one = ({ field, value }: FacetChoice) => protocol === 'typesense' ? `${field}:=\`${value}\`` : `${field} = ${filterValue(value)}`
  return [
    ...(own ? [own] : []),
    ...chosenFields(chosen).map(field => chosen.filter(choice => choice.field === field).map(one).join(protocol === 'typesense' ? ' || ' : ' OR ')),
  ]
}

const chosenFields = (chosen: FacetChoice[]) => [...new Set(chosen.map(({ field }) => field))]

const allOf = (filters: string[], and: string) => filters.length > 1 ? filters.map(filter => `(${filter})`).join(and) : filters[0]

/** The counts of an answer, in the shape its protocol gives them. */
function readFacets(root: Record<string, unknown>): FacetCount[] {
  const group = (field: unknown, values: unknown): FacetCount => ({
    field: String(field ?? ''),
    values: (Array.isArray(values) ? values : [])
      .filter(isRecord)
      .map(entry => ({ value: String(entry.value ?? ''), count: Number(entry.count) || 0 }))
      .filter(entry => entry.value && entry.count > 0),
  })
  const groups = isRecord(root.facetDistribution)
    ? Object.entries(root.facetDistribution).map(([field, counts]) =>
        group(field, Object.entries(isRecord(counts) ? counts : {}).map(([value, count]) => ({ value, count }))))
    : Array.isArray(root.facet_counts)
      // A backtick cannot be written inside a Typesense filter value.
      ? root.facet_counts.filter(isRecord).map(facet => group(facet.field_name, facet.counts)).map(facet => ({ ...facet, values: facet.values.filter(({ value }) => !value.includes('`')) }))
      : (Array.isArray(root.facets) ? root.facets : []).filter(isRecord).map(facet => group(facet.column, facet.values))
  return groups
    .filter(facet => facet.field)
    .map(facet => ({ ...facet, values: facet.values.sort((a, b) => b.count - a.count) }))
}

/**
 * Search the endpoint. A field the visitor chose values of is counted by a
 * second search that leaves those choices out, or the other values, which can
 * still be added, would have no counts.
 */
export async function queryEndpoint(opts: SearchQueryOptions): Promise<SearchQueryResult> {
  const chosen = opts.chosen ?? []
  const again = chosenFields(chosen).filter(field => opts.facets?.includes(field))
  const [answer, ...counts] = await Promise.all([
    askEndpoint(opts),
    ...again.map(field => askEndpoint({ ...opts, limit: 0, facets: [field], chosen: chosen.filter(choice => choice.field !== field) })),
  ])
  const facets = answer.facets.map((facet) => {
    const all = counts[again.indexOf(facet.field)]?.facets.find(({ field }) => field === facet.field)
    if (!all)
      return facet
    // Only the most common values are counted: a chosen one may not be among them.
    const missing = facet.values.filter(({ value }) => !all.values.some(entry => entry.value === value) && chosen.some(choice => choice.field === facet.field && choice.value === value))
    return { ...facet, values: [...all.values, ...missing] }
  })
  return { ...answer, facets }
}

async function askEndpoint(opts: SearchQueryOptions): Promise<SearchQueryResult> {
  const base = opts.endpoint.trim().replace(/\/+$/, '')
  if (!base)
    return { hits: [], found: 0, tookMs: 0, facets: [] }
  if (!base.startsWith('/') && !/^https?:\/\//i.test(base))
    throw new Error('SearchHQ endpoint must be a relative path or HTTP(S) URL.')

  const proto = resolveProtocol(base, opts.protocol)
  const collection = (opts.collection || 'documents').trim()
  const limit = opts.limit ?? 6
  const titleField = opts.titleField || 'title'
  const subtitleField = opts.subtitleField || 'subtitle'
  const urlField = opts.urlField || 'url'
  const categoryField = opts.categoryField || 'category'
  // Only fields somebody named: the engine refuses a search in one the collection does not have.
  const queryBy = opts.queryBy || [titleField, opts.subtitleField].filter(Boolean).join(',')
  const filters = proto === 'demo' ? [] : filtersFor(proto, opts.filter, opts.chosen)
  const facets = opts.facets ?? []
  const started = performance.now()

  let url = base
  const headers: Record<string, string> = { Accept: 'application/json' }
  const init: RequestInit = { method: 'GET', headers, signal: opts.signal }

  if (proto === 'demo') {
    const params = new URLSearchParams({
      q: opts.query,
      stem: opts.stem || 'en',
      typos: String(opts.typos ?? 1),
    })
    url = `${base}${base.includes('?') ? '&' : '?'}${params.toString()}`
  }
  else if (proto === 'typesense') {
    const params = new URLSearchParams({
      q: opts.query,
      query_by: queryBy,
      per_page: String(limit),
      num_typos: String(opts.typos ?? 1),
      highlight_full_fields: queryBy,
      highlight_start_tag: MARK_START,
      highlight_end_tag: MARK_END,
      ...(filters.length ? { filter_by: allOf(filters, ' && ')! } : {}),
      ...(facets.length ? { facet_by: facets.join(',') } : {}),
    })
    url = `${searchUrl(base, proto, collection)}?${params.toString()}`
    if (opts.apiKey)
      headers['X-TYPESENSE-API-KEY'] = opts.apiKey
  }
  else if (proto === 'meilisearch') {
    url = searchUrl(base, proto, collection)
    init.method = 'POST'
    headers['Content-Type'] = 'application/json'
    if (opts.apiKey)
      headers.Authorization = `Bearer ${opts.apiKey}`
    init.body = JSON.stringify({
      q: opts.query,
      limit,
      attributesToHighlight: [titleField, subtitleField, ...parseSuggestions(opts.queryBy)],
      highlightPreTag: MARK_START,
      highlightPostTag: MARK_END,
      ...(filters.length ? { filter: filters } : {}),
      ...(facets.length ? { facets } : {}),
    })
  }
  else {
    url = searchUrl(base, proto, collection)
    init.method = 'POST'
    headers['Content-Type'] = 'application/json'
    if (opts.apiKey)
      headers.Authorization = `Bearer ${opts.apiKey}`
    init.body = JSON.stringify({
      q: opts.query,
      limit,
      typos: opts.typos ?? 1,
      ...(filters.length ? { filter: allOf(filters, ' AND ') } : {}),
      ...(facets.length ? { facets: facets.join(',') } : {}),
    })
  }

  const res = await fetch(url, init)
  const payload = await res.json().catch(() => null)
  if (!res.ok) {
    const msg = payload?.error?.message || payload?.message || `Search request failed (${res.status})`
    throw new SearchError(String(msg), res.status)
  }

  const elapsed = Math.max(0.1, Number((performance.now() - started).toFixed(1)))
  const root = isRecord(payload?.data) ? payload.data : isRecord(payload) ? payload : {}
  if (!Array.isArray(root.hits))
    throw new Error('The endpoint did not answer with search results.')
  const rawHits: unknown[] = root.hits
  const found = Number(root.found ?? root.estimatedTotalHits ?? rawHits.length)
  const tookMs = Number(root.took_ms ?? root.search_time_ms ?? root.processingTimeMs ?? elapsed)

  const hits: SearchItem[] = rawHits.slice(0, limit).map((entry: unknown, idx: number) => {
    const row = isRecord(entry) ? entry : {}
    const doc = isRecord(row.document) ? row.document : row
    const titleKey = fieldWithText(doc, titleField, ['title', 'name', 'heading', 'id'])
    const subtitleKey = fieldWithText(doc, subtitleField, ['subtitle', 'description', 'excerpt', 'body', 'city'])
    const title = readField(doc, titleKey, []) || `Result #${idx + 1}`
    const subtitle = readField(doc, subtitleKey, [])
    const href = readField(doc, urlField, ['url', 'href', 'path', 'permalink'])
    const category = readField(doc, categoryField, ['category', 'type', 'section', 'group'])
    return {
      id: String(row.id ?? doc.id ?? `live-${idx}`),
      title,
      subtitle: subtitle || undefined,
      href: href || undefined,
      category: category || undefined,
      source: 'live',
      titleMarks: readMarks(row, titleKey),
      subtitleMarks: readMarks(row, subtitleKey),
    }
  })

  return { hits, found, tookMs, facets: readFacets(root) }
}
