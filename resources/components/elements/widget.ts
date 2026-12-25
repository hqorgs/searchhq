import type { FacetChoice, FacetCount, SearchItem } from './search-client'
import { detectHostDarkMode, filterLocalItems, highlightText, isSafeUrl, markedHtml, parseItems, parseSuggestions, queryEndpoint, SearchError } from './search-client'

/**
 * What <searchhq-search> and <searchhq-search-box> share.
 *
 * A component's shadow DOM is rebuilt whenever one of its properties changes,
 * the text input included. That would end an input method's composition halfway
 * through a word, so nothing is written to a component while it is composing.
 */
export interface SearchWidget extends HTMLElement {
  endpoint: string
  collection: string
  apiKey: string
  protocol: string
  theme: string
  stem: string
  typos: number
  queryBy: string
  titleField: string
  subtitleField: string
  urlField: string
  categoryField: string
  filter: string
  facets: string
  limit: number
  resultsHref: string
  /** Tell SearchHQ what was searched and opened, for the owner's Analytics page. */
  analytics: boolean
  /** The widget's own words in another language: JSON, by the names in LABELS. */
  labels: string
  items: string
  query: string
  results: unknown[]
  pending: boolean
  tookMs: number
  totalFound: number
  notice: string
  facetCounts: unknown[]
  chosen: unknown[]
  stemEnabled: boolean
  activeIdx: number
}

/** A result as the templates draw it. */
export interface ResultRow {
  idx: number
  id: string
  active: boolean
  /** Null when the result has no address a page may link to. */
  href: string | null
  titleHtml: string
  subtitleHtml: string
  category: string
  badges: string[]
}

/** One field to narrow by, as the templates draw it. */
export interface FacetRow {
  field: string
  label: string
  chips: Array<{ /** Keeps the focus on the chip when the list is drawn again. */ key: string, field: string, value: string, count: number, on: boolean, class: string }>
}

interface Internals {
  itemsRaw?: string
  items?: SearchItem[]
  request?: AbortController
  timer?: ReturnType<typeof setTimeout>
  composing: boolean
  /** The results listed are the last search's, until this one's arrive. */
  stale?: boolean
  /** What screen readers were last told. */
  said?: string
  /** The search whose results are shown, until it is reported. */
  unreported?: { query: string, found: number }
  reporting?: ReturnType<typeof setTimeout>
  /** The words the last answer was for. */
  counted?: string
  labelsRaw?: string
  labels?: Record<string, unknown>
  /** The change that waits for the composition to end. */
  held?: () => void
}

const internals = new WeakMap<SearchWidget, Internals>()

function inside(widget: SearchWidget): Internals {
  let own = internals.get(widget)
  if (!own) {
    own = { composing: false }
    internals.set(widget, own)
  }
  return own
}

/** Every word a widget shows by itself. `%s` is the query, the field or the number it speaks of. */
export const LABELS = {
  search: 'Search',
  clear: 'Clear search',
  close: 'Close search',
  suggested: 'Suggested searches',
  try: 'Try:',
  recentSearches: 'Recent searches',
  recent: 'Recent:',
  clearRecent: 'Clear',
  narrowBy: 'Narrow by %s',
  resultList: 'Results',
  oneResult: '1 result',
  results: '%s results',
  noResults: 'No matches for "%s"',
  noResultsHelp: 'Try a shorter or a different word.',
  seeAll: 'See all results',
  error: 'Search is not working right now. Try again in a moment.',
  hints: '\u2191\u2193 navigate \u00B7 \u21B5 open \u00B7 esc close',
} as const

/** One of the widget's own words, as the page translated it or in English. */
export function labelOf(widget: SearchWidget, key: string, value = ''): string {
  const own = inside(widget)
  const raw = String(widget.labels || '')
  if (own.labelsRaw !== raw) {
    own.labelsRaw = raw
    own.labels = undefined
    try {
      const parsed: unknown = raw ? JSON.parse(raw) : undefined
      own.labels = parsed && typeof parsed === 'object' ? parsed as Record<string, unknown> : undefined
    }
    catch {
      console.error('[searchhq] `labels` is not valid JSON, so the English words are shown.')
    }
  }
  const text = own.labels?.[key]
  return (typeof text === 'string' ? text : LABELS[key as keyof typeof LABELS]).replace('%s', () => value)
}

const DEBOUNCE_MS = 80
const FACET_VALUES = 8
const DEFAULT_LIMIT = 6

/** How many results the endpoint is asked for, and how many of the page's own items are listed. */
function resultLimit(widget: SearchWidget): number {
  const limit = Math.floor(Number(widget.limit))
  return limit >= 1 ? Math.min(limit, 100) : DEFAULT_LIMIT
}

const withQuery = (href: string, query: string) => `${href}${href.includes('?') ? '&' : '?'}q=${encodeURIComponent(query)}`

/** What the person setting the widget up can do about a failure. Visitors are told only that it does not work. */
function hintFor(status: number | undefined, widget: SearchWidget): string {
  if (status === undefined)
    return `No usable answer from "${widget.endpoint}". Check \`endpoint\` and \`protocol\`, and that the server lets this site's origin ask.`
  if (status === 401)
    return 'The key was not accepted. Check `api-key`: a search-only key starts with searchhq_pk_. A scoped key needs protocol="typesense".'
  if (status === 403)
    return `This key may not search "${widget.collection}".`
  if (status === 404)
    return `There is no collection "${widget.collection}", or it has no field that \`query-by\`, \`title-field\` or \`subtitle-field\` names. Check those, \`endpoint\` and \`protocol\`.`
  if (status === 429)
    return 'Too many searches a second for the plan.'
  if (status < 500)
    return 'Check `query-by`, `filter` and `facets`: they must name fields of the collection, and `filter` is written as `protocol` writes filters.'
  return 'The search engine could not answer. Try again in a moment.'
}

export function localItems(widget: SearchWidget): SearchItem[] {
  const own = inside(widget)
  const raw = String(widget.items || '')
  if (own.itemsRaw !== raw || !own.items) {
    own.itemsRaw = raw
    own.items = parseItems(raw)
  }
  return own.items
}

function notify(widget: SearchWidget, name: string, detail: unknown, cancelable = false): boolean {
  return widget.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true, cancelable }))
}

/** Forget the search in flight, or the one about to start. */
export function cancelSearch(widget: SearchWidget): void {
  const own = inside(widget)
  own.request?.abort()
  own.request = undefined
  own.held = undefined
  clearTimeout(own.timer)
}

const REPORTS = 'https://searchhq.org/api/widget-searches'
/** Results that stood this long were read. What came before was somebody still typing. */
const READ_AFTER_MS = 2000

/** Send what was searched or opened, when the page asks for it and the key says whose it is. Nothing waits for it. */
function report(widget: SearchWidget, what: { query: string, found?: number, opened?: { id: string, title: string } }): void {
  const key = String(widget.apiKey || '')
  if (!widget.analytics || !key.startsWith('searchhq_'))
    return
  // As plain text the browser asks no permission first, and `keepalive` lets it finish while the page is left.
  fetch(REPORTS, { method: 'POST', keepalive: true, credentials: 'omit', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ key, collection: widget.collection, ...what }) }).catch(() => {})
}

/** Report the search whose results are shown, once. */
function reportSearch(widget: SearchWidget, opened?: SearchItem): void {
  const own = inside(widget)
  clearTimeout(own.reporting)
  const searched = own.unreported
  own.unreported = undefined
  if (searched || opened)
    report(widget, { query: widget.query.trim(), ...searched, ...(opened && { opened: { id: opened.id, title: opened.title } }) })
}

export interface SearchOptions {
  /** Local items listed before anything is typed. */
  idleItems: number
  /** Where a result without an address of its own leads. */
  fallbackHref?: string
}

/** Show the local matches now, and the endpoint's once it answers. */
export function search(widget: SearchWidget, text: string, { idleItems, fallbackHref }: SearchOptions): void {
  cancelSearch(widget)
  const own = inside(widget)
  const query = text.trim()
  const endpoint = String(widget.endpoint || '').trim()
  const chosen = query ? widget.chosen as FacetChoice[] : []
  // The page's own items have no such fields, so none of them can match a choice.
  const local = chosen.length ? [] : query ? filterLocalItems(localItems(widget), query, resultLimit(widget)) : localItems(widget).slice(0, idleItems)

  clearTimeout(own.reporting)
  // Narrowing the results of the same words is not another search.
  if (query !== own.counted)
    own.counted = own.unreported = undefined
  widget.pending = Boolean(query && endpoint)
  // The last results stay until the new ones come, or the list would collapse and grow with every letter.
  own.stale = widget.pending && !local.length && widget.results.length > 0
  widget.query = text
  widget.activeIdx = 0
  widget.notice = ''
  if (!own.stale) {
    widget.results = local
    widget.totalFound = local.length
    widget.tookMs = -1
  }
  if (!query) {
    widget.chosen = []
    widget.facetCounts = []
  }
  if (!widget.pending)
    return

  const request = new AbortController()
  own.request = request
  const settle = (change: () => void) => {
    if (own.request !== request)
      return
    const apply = () => {
      own.request = undefined
      widget.pending = false
      own.stale = false
      change()
    }
    if (own.composing)
      own.held = apply
    else
      apply()
  }
  own.timer = setTimeout(async () => {
    try {
      const answer = await queryEndpoint({
        endpoint,
        collection: widget.collection,
        apiKey: widget.apiKey,
        protocol: widget.protocol,
        query,
        limit: resultLimit(widget),
        stem: widget.stemEnabled ? (widget.stem || 'en') : 'none',
        typos: Number(widget.typos ?? 1),
        queryBy: widget.queryBy,
        titleField: widget.titleField,
        subtitleField: widget.subtitleField,
        urlField: widget.urlField,
        categoryField: widget.categoryField,
        filter: widget.filter,
        facets: parseSuggestions(widget.facets),
        chosen,
        signal: request.signal,
      })
      settle(() => {
        const elsewhere = fallbackHref ? withQuery(fallbackHref, query) : undefined
        widget.results = [...local, ...answer.hits.map(hit => ({ ...hit, href: hit.href || elsewhere }))]
        widget.tookMs = answer.tookMs
        widget.totalFound = answer.found + local.length
        widget.facetCounts = answer.facets
        if (own.counted !== query) {
          own.counted = query
          own.unreported = { query, found: answer.found }
        }
        if (own.unreported)
          own.reporting = setTimeout(reportSearch, READ_AFTER_MS, widget)
        notify(widget, 'searchhq:results', { query, hits: answer.hits, found: answer.found, tookMs: answer.tookMs, facets: answer.facets, chosen })
      })
    }
    catch (error) {
      settle(() => {
        const status = error instanceof SearchError ? error.status : undefined
        const message = error instanceof Error ? error.message : String(error)
        widget.results = local
        widget.totalFound = local.length
        widget.notice = labelOf(widget, 'error')
        console.error(`[searchhq] Search failed${status ? ` (${status})` : ''}: ${message}\n${hintFor(status, widget)}`)
        notify(widget, 'searchhq:error', { message, status, query })
      })
    }
  }, DEBOUNCE_MS)
}

/** True while an input method is still building the word, when Enter and the arrows belong to it. */
export function isComposing(event: KeyboardEvent): boolean {
  return event.isComposing || event.keyCode === 229
}

export function startComposing(widget: SearchWidget): void {
  inside(widget).composing = true
}

export function endComposing(widget: SearchWidget): void {
  const own = inside(widget)
  own.composing = false
  own.held?.()
  own.held = undefined
}

const listed = (widget: SearchWidget) => widget.results as SearchItem[]

export function resultRows(widget: SearchWidget): ResultRow[] {
  return listed(widget).map((item, idx) => ({
    idx,
    id: `shq-option-${idx}`,
    active: idx === widget.activeIdx,
    href: isSafeUrl(item.href) ? item.href! : null,
    titleHtml: item.titleMarks ? markedHtml(item.titleMarks) : highlightText(item.title, widget.query),
    subtitleHtml: item.subtitleMarks ? markedHtml(item.subtitleMarks) : item.subtitle ? highlightText(item.subtitle, widget.query) : '',
    category: item.category ?? '',
    badges: item.badges ?? [],
  }))
}

/** The values to narrow by. One that is chosen stays listed, so it can always be taken back. */
export function facetRows(widget: SearchWidget): FacetRow[] {
  const chosen = widget.chosen as FacetChoice[]
  return (widget.facetCounts as FacetCount[]).map(({ field, values }) => {
    const on = chosen.filter(choice => choice.field === field).map(choice => choice.value)
    const listed = [
      ...on.map(value => ({ value, count: values.find(entry => entry.value === value)?.count ?? 0 })),
      ...values.filter(entry => !on.includes(entry.value)),
    ].slice(0, Math.max(FACET_VALUES, on.length))
    return {
      field,
      label: field.replace(/[_.]+/g, ' '),
      chips: listed.map(entry => ({ ...entry, key: `${field}:${entry.value}`, field, on: on.includes(entry.value), class: on.includes(entry.value) ? 'shq-chip shq-chip-on' : 'shq-chip' })),
    }
  }).filter(row => row.chips.length > 0)
}

/** Choose the value an event happened on, or take it back. Returns whether there was one. */
export function toggleFacet(widget: SearchWidget, event: Event): boolean {
  const chip = (event.target as Element | null)?.closest?.('[data-facet]')
  const field = chip?.getAttribute('data-facet')
  const value = chip?.getAttribute('data-value')
  if (!field || value === null || value === undefined)
    return false
  const chosen = widget.chosen as FacetChoice[]
  const others = chosen.filter(choice => choice.field !== field || choice.value !== value)
  widget.chosen = others.length < chosen.length ? others : [...chosen, { field, value }]
  return true
}

export function moveActive(widget: SearchWidget, by: 1 | -1): void {
  const count = listed(widget).length
  if (count)
    widget.activeIdx = (widget.activeIdx + by + count) % count
}

/** The result an event happened on, or -1. */
export function resultAt(event: Event): number {
  const row = (event.target as Element | null)?.closest?.('[data-idx]')
  return Number(row?.getAttribute('data-idx') ?? -1)
}

/**
 * Tell the page a result was chosen, and go there unless it says not to.
 * A click that opens a new tab or window is left to the browser. Returns
 * whether this page moved on, so the caller knows to close.
 */
export function chooseResult(widget: SearchWidget, idx: number, event: Event): boolean {
  const item = listed(widget)[idx]
  if (!item)
    return false
  if (item.source !== 'local')
    reportSearch(widget, item)
  const allowed = notify(widget, 'searchhq:select', { item, query: widget.query, source: item.source ?? 'live' }, true)
  if (event instanceof MouseEvent && (event.metaKey || event.ctrlKey || event.shiftKey)) {
    if (!allowed)
      event.preventDefault()
    return false
  }
  event.preventDefault()
  if (allowed && isSafeUrl(item.href))
    globalThis.location.assign(item.href!)
  return true
}

export function resultCount(widget: SearchWidget): string {
  if (widget.pending || widget.notice || !widget.query.trim())
    return ''
  return widget.totalFound === 1 ? labelOf(widget, 'oneResult') : labelOf(widget, 'results', widget.totalFound.toLocaleString())
}

/** The page's own search page for this query, when it has one and there is more to see there. */
export function moreHref(widget: SearchWidget): string {
  return !widget.pending && !widget.notice && widget.totalFound > widget.results.length ? resultsPage(widget) : ''
}

/** The page's own search page for what is typed, when it has one. */
export function resultsPage(widget: SearchWidget): string {
  const query = widget.query.trim()
  return query && isSafeUrl(widget.resultsHref) ? withQuery(widget.resultsHref.trim(), query) : ''
}

/** Whether the results listed are those of what is typed, so one of them may be chosen. */
export const isSettled = (widget: SearchWidget): boolean => !inside(widget).stale

const SAY_AFTER_MS = 150

/**
 * Tell screen readers how a search went. The region is new after every redraw,
 * and they read what changes in a region that is there: so its text comes a
 * moment later, once per answer. Returns what stops it.
 */
export function followUpdates(widget: SearchWidget): () => void {
  const own = inside(widget)
  let timer: ReturnType<typeof setTimeout> | undefined
  const say = () => {
    const text = widget.notice || resultCount(widget)
    if (text === own.said)
      return
    own.said = text
    clearTimeout(timer)
    timer = setTimeout(() => {
      const region = widget.shadowRoot?.querySelector('.shq-sr')
      if (region)
        region.textContent = text
    }, SAY_AFTER_MS)
  }
  widget.addEventListener('stx:updated', say)
  return () => {
    widget.removeEventListener('stx:updated', say)
    clearTimeout(timer)
  }
}

/** Keep `data-resolved-theme` in step with the page. Returns what stops it. */
export function followTheme(widget: SearchWidget): () => void {
  const sync = () => {
    const resolved = detectHostDarkMode(widget.theme)
    if (widget.getAttribute('data-resolved-theme') !== resolved)
      widget.setAttribute('data-resolved-theme', resolved)
  }
  sync()
  widget.addEventListener('stx:updated', sync)
  const observer = new MutationObserver(sync)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] })
  const scheme = matchMedia('(prefers-color-scheme: dark)')
  scheme.addEventListener('change', sync)
  return () => {
    widget.removeEventListener('stx:updated', sync)
    observer.disconnect()
    scheme.removeEventListener('change', sync)
  }
}
