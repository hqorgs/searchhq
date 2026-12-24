import type { FacetChoice, FacetCount, SearchItem } from './search-client'
import { detectHostDarkMode, filterLocalItems, highlightText, isSafeUrl, parseItems, parseSuggestions, queryEndpoint } from './search-client'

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
  live: boolean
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

const NOT_WORKING = 'Search is not working right now. Try again in a moment.'
const DEBOUNCE_MS = 80
const FACET_VALUES = 8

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
  const local = chosen.length ? [] : query ? filterLocalItems(localItems(widget), query, 6) : localItems(widget).slice(0, idleItems)

  widget.query = text
  widget.activeIdx = 0
  widget.results = local
  widget.totalFound = local.length
  widget.tookMs = -1
  widget.notice = ''
  if (!query) {
    widget.chosen = []
    widget.facetCounts = []
  }
  widget.pending = Boolean(query && endpoint)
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
        limit: 6,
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
        const elsewhere = fallbackHref ? `${fallbackHref}${fallbackHref.includes('?') ? '&' : '?'}q=${encodeURIComponent(query)}` : undefined
        widget.results = [...local, ...answer.hits.map(hit => ({ ...hit, href: hit.href || elsewhere }))]
        widget.tookMs = answer.tookMs
        widget.totalFound = answer.found + local.length
        widget.facetCounts = answer.facets
        notify(widget, 'searchhq:results', { query, hits: answer.hits, found: answer.found, tookMs: answer.tookMs, facets: answer.facets, chosen })
      })
    }
    catch (error) {
      settle(() => {
        widget.notice = NOT_WORKING
        notify(widget, 'searchhq:error', { message: error instanceof Error ? error.message : NOT_WORKING, query })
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
    titleHtml: highlightText(item.title, widget.query),
    subtitleHtml: item.subtitle ? highlightText(item.subtitle, widget.query) : '',
    category: item.category ?? '',
    badges: item.badges ?? [],
    live: item.source === 'live',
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
  return widget.totalFound === 1 ? '1 result' : `${widget.totalFound} results`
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
