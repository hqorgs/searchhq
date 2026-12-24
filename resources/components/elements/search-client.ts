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
  signal?: AbortSignal
}

export interface SearchQueryResult {
  hits: SearchItem[]
  found: number
  tookMs: number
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

export function isSafeUrl(url?: string): boolean {
  if (!url)
    return false
  const trimmed = url.trim()
  if (!trimmed)
    return false
  if (trimmed.startsWith('/') && !trimmed.startsWith('//'))
    return true
  if (trimmed.startsWith('#'))
    return true
  return /^https?:\/\//i.test(trimmed)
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
  const safe = escapeHtml(String(text || ''))
  const tokens = String(query || '')
    .trim()
    .split(/\s+/)
    .map(t => t.trim())
    .filter(t => t.length >= 2)
    .slice(0, 5)
  if (!tokens.length)
    return safe
  const escapedTokens = tokens
    .sort((a, b) => b.length - a.length)
    .map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const pattern = new RegExp(`(${escapedTokens.join('|')})`, 'gi')
  return safe.replace(pattern, '<mark class="shq-mark">$1</mark>')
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

function readField(doc: Record<string, unknown>, field: string, fallbacks: string[]): string {
  for (const key of [field, ...fallbacks]) {
    const val = doc[key]
    if (typeof val === 'string' && val.trim())
      return val.trim()
  }
  return ''
}

export async function queryEndpoint(opts: SearchQueryOptions): Promise<SearchQueryResult> {
  const base = opts.endpoint.trim().replace(/\/+$/, '')
  if (!base)
    return { hits: [], found: 0, tookMs: 0 }
  if (!base.startsWith('/') && !/^https?:\/\//i.test(base))
    throw new Error('SearchHQ endpoint must be a relative path or HTTP(S) URL.')

  const proto = resolveProtocol(base, opts.protocol)
  const collection = (opts.collection || 'documents').trim()
  const limit = opts.limit ?? 6
  const titleField = opts.titleField || 'title'
  const subtitleField = opts.subtitleField || 'subtitle'
  const urlField = opts.urlField || 'url'
  const categoryField = opts.categoryField || 'category'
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
      query_by: opts.queryBy || `${titleField},${subtitleField}`,
      per_page: String(limit),
    })
    url = `${base}/collections/${encodeURIComponent(collection)}/documents/search?${params.toString()}`
    if (opts.apiKey)
      headers['X-TYPESENSE-API-KEY'] = opts.apiKey
  }
  else if (proto === 'meilisearch') {
    url = `${base}/indexes/${encodeURIComponent(collection)}/search`
    init.method = 'POST'
    headers['Content-Type'] = 'application/json'
    if (opts.apiKey)
      headers.Authorization = `Bearer ${opts.apiKey}`
    init.body = JSON.stringify({ q: opts.query, limit })
  }
  else {
    url = `${base}/v1/collections/${encodeURIComponent(collection)}/search`
    init.method = 'POST'
    headers['Content-Type'] = 'application/json'
    if (opts.apiKey)
      headers.Authorization = `Bearer ${opts.apiKey}`
    init.body = JSON.stringify({
      q: opts.query,
      limit,
      typos: opts.typos ?? 1,
    })
  }

  const res = await fetch(url, init)
  const payload = await res.json().catch(() => ({}))
  if (!res.ok) {
    const msg = payload?.error?.message || payload?.message || `Search request failed (${res.status})`
    throw new Error(String(msg))
  }

  const elapsed = Math.max(0.1, Number((performance.now() - started).toFixed(1)))
  const root = isRecord(payload?.data) ? payload.data : isRecord(payload) ? payload : {}
  const rawHits = Array.isArray(root.hits) ? root.hits : []
  const found = Number(root.found ?? root.estimatedTotalHits ?? rawHits.length)
  const tookMs = Number(root.took_ms ?? root.search_time_ms ?? root.processingTimeMs ?? elapsed)

  const hits: SearchItem[] = rawHits.slice(0, limit).map((entry: unknown, idx: number) => {
    const row = isRecord(entry) ? entry : {}
    const doc = isRecord(row.document) ? row.document : row
    const matchKinds = Array.isArray(row.match_kinds) ? row.match_kinds.map(String) : []
    const title = readField(doc, titleField, ['title', 'name', 'heading', 'id']) || `Result #${idx + 1}`
    const subtitle = readField(doc, subtitleField, ['subtitle', 'description', 'excerpt', 'body', 'city'])
    const href = readField(doc, urlField, ['url', 'href', 'path', 'permalink'])
    const category = readField(doc, categoryField, ['category', 'type', 'section', 'group']) || 'Live hit'
    return {
      id: String(row.id ?? doc.id ?? `live-${idx}`),
      title,
      subtitle: subtitle || undefined,
      href: href || undefined,
      category,
      badges: matchKinds.length ? matchKinds : undefined,
      source: 'live',
    }
  })

  return { hits, found, tookMs }
}
