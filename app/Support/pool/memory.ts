import type { CollectionSchemaInput, CurationRule, NamespaceUsage, PoolQuota, SearchHit, SearchQueryInput, SearchResponse, StemLanguage, StopwordSet, SynonymRule, UpsertResult } from './types'
import { Buffer } from 'node:buffer'
import { HttpError } from '@stacksjs/error-handling'
import { haversineMeters, nativeFilter, parseGeoPoint, typesenseFilter } from './filters'
import { stemFallbackToken } from './stemming'

/**
 * The in-process engine: what development and the tests use when
 * ZIG_SEARCH_POOL_URL is unset, never production (`poolMode` in runtime.ts).
 *
 * It must refuse what a real node refuses, or a mistake passes every test and
 * fails for customers. tests/feature/engine-contract.test.ts runs the same
 * checks against both.
 */
export interface MemCollection {
  schema: CollectionSchemaInput
  docs: Map<string, Record<string, unknown>>
  synonyms: Map<string, SynonymRule>
  curations: Map<string, CurationRule>
}

export interface MemNamespace {
  name: string
  max_collections: number
  max_documents: number
  searches_per_second: number
  collections: Map<string, MemCollection>
  aliases: Map<string, string>
  presets: Map<string, Record<string, unknown>>
  stopwords: Map<string, StopwordSet>
  searches: number
  documents_put: number
  documents_deleted: number
  bytes_in: number
  limited: number
}

export const memNamespaces = new Map<string, MemNamespace>()
export const memKeys = new Map<string, { id: string, key: string, namespace: string, actions: string[], collections: string, allowedOrigins?: string[], allowedIps?: string[] }>()

export function resetMemoryPool(): void {
  memNamespaces.clear()
  memKeys.clear()
}

export function getMemNamespace(name: string): MemNamespace {
  const ns = memNamespaces.get(name)
  if (!ns)
    throw new HttpError(404, `Namespace "${name}" does not exist.`)
  return ns
}

export function ensureMemNamespace(name: string, quota: PoolQuota): MemNamespace {
  let ns = memNamespaces.get(name)
  if (!ns) {
    ns = {
      name,
      max_collections: quota.maxCollections,
      max_documents: quota.maxDocuments,
      searches_per_second: quota.searchesPerSecond,
      collections: new Map(),
      aliases: new Map(),
      presets: new Map(),
      stopwords: new Map(),
      searches: 0,
      documents_put: 0,
      documents_deleted: 0,
      bytes_in: 0,
      limited: 0,
    }
    memNamespaces.set(name, ns)
  }
  return ns
}

export function memDescribeNamespace(ns: MemNamespace): NamespaceUsage {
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

/** Edits between two words, at most `max + 1`. Two swapped letters are one edit, as they are to the engine. */
function boundedLevenshtein(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max)
    return max + 1
  let before: number[] = []
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const current = [i]
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      let edits = Math.min(previous[j]! + 1, current[j - 1]! + 1, previous[j - 1]! + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        edits = Math.min(edits, before[j - 2]! + 1)
      current.push(edits)
    }
    before = previous
    previous = current
  }
  return Math.min(previous[b.length]!, max + 1)
}

/** A collection of a namespace, by its name or an alias, or 404. */
export function memCollection(namespace: string, name: string): MemCollection {
  const ns = getMemNamespace(namespace)
  const col = ns.collections.get(ns.aliases.get(name) ?? name)
  if (!col)
    throw new HttpError(404, `Collection "${name}" not found.`)
  return col
}

export function memPutDocuments(namespace: string, collection: string, documents: Array<Record<string, unknown>>): UpsertResult {
  const ns = getMemNamespace(namespace)
  const col = memCollection(namespace, collection)
  const idField = col.schema.id ?? 'id'
  let total = [...ns.collections.values()].reduce((sum, c) => sum + c.docs.size, 0)
  const result: UpsertResult = { put: 0, failed: 0, refused: 0, errors: [] }
  documents.forEach((doc, index) => {
    const rawId = doc[idField]
    if (rawId === undefined || rawId === null || String(rawId) === '') {
      result.failed++
      result.errors.push({ line: index + 1, error: 'NoId' })
      return
    }
    const id = String(rawId)
    if (!col.docs.has(id)) {
      if (ns.max_documents > 0 && total >= ns.max_documents) {
        result.refused++
        return
      }
      total++
    }
    col.docs.set(id, doc)
    result.put++
  })
  ns.documents_put += result.put
  ns.bytes_in += Buffer.byteLength(documents.map(doc => JSON.stringify(doc)).join('\n'), 'utf8')
  return result
}

const words = (text: string): string[] => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean)

/** How many typos the engine forgives in a word of this length. */
const typosFor = (word: string, allowed: number): number => Math.min(allowed, word.length >= 8 ? 2 : word.length >= 4 ? 1 : 0)

/** The typos between a query word and the closest of a document's words, or null when none is close. */
function closest(term: string, isLast: boolean, held: string[], stem: StemLanguage, allowed: number): number | null {
  if (held.some(word => word === term || (isLast && word.startsWith(term)) || (stem !== 'none' && stemFallbackToken(word, stem) === stemFallbackToken(term, stem))))
    return 0
  const max = typosFor(term, allowed)
  const best = max === 0 ? 1 : Math.min(...held.map(word => boundedLevenshtein(term, word, max)), max + 1)
  return best <= max ? best : null
}

/** Each query word with the words that may stand in for it: `root` rules go one way, others both. */
function withSynonyms(terms: string[], rules: Iterable<SynonymRule>): string[][] {
  const known = [...rules].map(rule => ({ root: rule.root?.toLowerCase(), synonyms: rule.synonyms.map(word => word.toLowerCase()) }))
  return terms.map(term => [term, ...known.filter(rule => rule.root ? rule.root === term : rule.synonyms.includes(term)).flatMap(rule => rule.synonyms)])
}

interface SortSpec { column: string, descending: boolean, near?: [number, number] }

/** `-price,name` or `coords@lat:lng` for the native API, `price:desc,name:asc` for the Typesense one. */
function sortSpecs(sort: string | undefined, typesense: boolean, columns: Set<string>): SortSpec[] {
  return (sort ?? '').split(',').map(part => part.trim()).filter(Boolean).map((part) => {
    if (!typesense && part.includes('@')) {
      const descending = part.startsWith('-')
      const body = descending ? part.slice(1) : part
      const [column, coords] = body.split('@')
      const [latStr, lngStr] = (coords ?? '').split(':')
      const lat = Number(latStr)
      const lng = Number(lngStr)
      if (!column || !columns.has(column))
        throw unknownColumn()
      if (!Number.isFinite(lat) || !Number.isFinite(lng))
        throw new HttpError(400, `Invalid geo sort "${part}".`)
      return { column, descending, near: [lat, lng] }
    }
    const spec = typesense
      ? { column: part.split(':')[0]!, descending: part.split(':')[1]?.toLowerCase() === 'desc' }
      : { column: part.replace(/^-/, ''), descending: part.startsWith('-') }
    if (!columns.has(spec.column))
      throw unknownColumn()
    return spec
  })
}

const unknownColumn = () => new HttpError(422, 'Filters, sorting and facets work on columns: one of the names is not a column of this collection.')

/** Documents with no value go last, whichever way the sort runs. */
function compareValues(a: unknown, b: unknown, descending: boolean): number {
  if (a === b)
    return 0
  if (a === undefined || a === null)
    return 1
  if (b === undefined || b === null)
    return -1
  return (a < b ? -1 : 1) * (descending ? -1 : 1)
}

export function memSearch(ns: MemNamespace, collection: string, query: SearchQueryInput): SearchResponse {
  const started = performance.now()
  const col = memCollection(ns.name, collection)

  const typesense = query.api === 'typesense'
  const { limit = 20, offset = 0, typos = 2 } = query
  if (typesense && limit > 250)
    throw new HttpError(422, 'Only upto 250 hits can be fetched per page.')
  if (typesense && offset > 10_000)
    throw new HttpError(422, 'Only upto 10000 hits can be fetched.')
  if (!typesense && (limit > 1000 || offset > 10_000 || typos > 2))
    throw new HttpError(400, 'limit, offset or typos is larger than this node allows.')
  const columns = new Set((col.schema.columns ?? []).map(column => column.name))
  const passes = query.filter?.trim() ? (typesense ? typesenseFilter : nativeFilter)(query.filter, columns) : () => true
  const sorts = sortSpecs(query.sort, typesense, columns)
  for (const facet of query.facets ?? []) {
    if (!columns.has(facet))
      throw unknownColumn()
  }
  const fields = query.fields?.length ? query.fields : col.schema.fields
  if (fields.some(field => !col.schema.fields.includes(field)))
    throw new HttpError(404, 'One of the fields to search is not a text field of this collection.')

  const vector = query.hybrid ?? query.vector
  if (vector) {
    const field = col.schema.vectors?.find(v => v.name === vector.field)
    if (!field || field.dims !== vector.values.length)
      throw new HttpError(400, field ? `"${vector.field}" has ${field.dims} dimensions.` : `"${vector.field}" is not a vector field of this collection.`)
  }

  const text = query.vector && !query.hybrid ? '' : (query.q ?? '').trim().toLowerCase()
  const terms = text === '*' ? [] : words(text)
  const alternatives = withSynonyms(terms, col.synonyms.values())
  // Curations are for searches by words alone.
  const rules = !vector
    ? [...col.curations.values()].filter(({ rule }) => rule.match === 'exact' ? text === rule.query.toLowerCase() : text.includes(rule.query.toLowerCase()))
    : []
  const excluded = new Set(rules.flatMap(rule => (rule.excludes ?? []).map(({ id }) => id)))
  const pinned = new Map(rules.flatMap(rule => (rule.includes ?? []).map(({ id, position }) => [id, position] as const)))

  const candidates = [...col.docs].filter(([id, doc]) => !excluded.has(id) && passes(doc))
  const matches = new Map<string, number>()
  for (const [id, doc] of candidates) {
    const held = fields.flatMap(field => words(String(doc[field] ?? '')))
    const typos = alternatives.map((options, at) => {
      const found = options.map(term => closest(term, at === terms.length - 1, held, col.schema.stem ?? 'none', query.typos ?? 2)).filter(n => n !== null)
      return found.length ? Math.min(...found) : null
    })
    if (!typos.includes(null))
      matches.set(id, (typos as number[]).reduce((sum, n) => sum + n, 0))
  }

  const near = vector
    ? candidates.filter(([, doc]) => Array.isArray(doc[vector.field]))
        .map(([id, doc]) => ({ id, score: Number(cosineSim(vector.values, doc[vector.field] as number[]).toFixed(6)) }))
        .sort((a, b) => b.score - a.score)
        .slice(0, vector.k ?? query.limit ?? 20)
    : []
  const lexical = candidates.filter(([id]) => matches.has(id)).sort(([a], [b]) => matches.get(a)! - matches.get(b)!).map(([id]) => id)

  let hits: SearchHit[]
  const hit = (id: string, score: number | null, extra: Partial<SearchHit> = {}): SearchHit => ({ id, score, ...extra, document: col.docs.get(id)! })
  if (query.hybrid) {
    const rrf = query.hybrid.rrf_k ?? 60
    const fused = new Map<string, number>()
    for (const ranked of [lexical, near.map(({ id }) => id)])
      ranked.forEach((id, at) => fused.set(id, (fused.get(id) ?? 0) + 0.5 / (rrf + at + 1)))
    hits = [...fused].sort((a, b) => b[1] - a[1]).map(([id, score]) => hit(id, Number(score.toFixed(6))))
  }
  else if (vector) {
    hits = near.map(({ id, score }) => hit(id, score))
  }
  else if (typesense) {
    hits = lexical.map(id => hit(id, 100 - matches.get(id)!))
  }
  else {
    hits = lexical.map(id => hit(id, null, { ranking: { typos: matches.get(id)! } }))
  }

  if (sorts.length) {
    hits.sort((a, b) => {
      for (const { column, descending, near } of sorts) {
        const left = near
          ? (() => {
              const pt = parseGeoPoint(a.document[column])
              return pt ? haversineMeters(near[0], near[1], pt[0], pt[1]) : null
            })()
          : a.document[column]
        const right = near
          ? (() => {
              const pt = parseGeoPoint(b.document[column])
              return pt ? haversineMeters(near[0], near[1], pt[0], pt[1]) : null
            })()
          : b.document[column]
        const order = compareValues(left, right, descending)
        if (order !== 0)
          return order
      }
      return 0
    })
  }
  const pins = [...pinned].filter(([id]) => col.docs.has(id)).sort((a, b) => a[1] - b[1])
  hits = hits.filter(({ id }) => !pinned.has(id))
  for (const [id, position] of pins)
    hits.splice(position - 1, 0, hit(id, null, { curated: true }))

  const facets = Object.fromEntries((query.facets ?? []).map((facet) => {
    const counts = new Map<string, number>()
    for (const { document } of hits) {
      const held = document[facet]
      for (const value of held === undefined || held === null ? [] : Array.isArray(held) ? held : [held])
        counts.set(String(value), (counts.get(String(value)) ?? 0) + 1)
    }
    return [facet, [...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([value, count]) => ({ value, count }))]
  }))

  // Counted once there is an answer to it, as the engine does.
  ns.searches++
  return {
    found: hits.length,
    hits: hits.slice(offset, offset + limit),
    facets: query.facets?.length ? facets : undefined,
    took_ms: Number((performance.now() - started).toFixed(2)),
  }
}
