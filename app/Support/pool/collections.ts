import type { PoolProject } from './namespaces'
import type { CollectionInfo, CollectionSchemaInput, CurationRule, SearchQueryInput, SearchResponse, SynonymRule, UpsertResult } from './types'
import { HttpError } from '@stacksjs/error-handling'
import { getMemNamespace, memCollection, memPutDocuments, memSearch } from './memory'
import { projectEngineKey } from './namespaces'
import { engineCount, engineFetch, engineList, enginePathPart, engineResponse, isLivePool } from './runtime'
import { idFieldOf, RefusedSearch, searchLive } from './search'
import { safeParseStemLanguage, validateStemLanguage } from './stemming'

/** The engine's rule for collection, alias and rule set names. */
export const COLLECTION_NAME = /^[\w-]{1,64}$/

const VALID_COLUMN_TYPES = new Set(['int', 'float', 'keyword', 'geo'])
const VALID_VECTOR_METRICS = new Set(['cosine', 'dot', 'l2'])
const VALID_VECTOR_QUANTIZATIONS = new Set(['int8', 'binary'])

export async function listCollections(project: PoolProject): Promise<CollectionInfo[]> {
  const { namespace, key } = await projectEngineKey(project)
  if (isLivePool()) {
    const res = await engineFetch('/v1/collections', { method: 'GET', apiKey: key })
    const raw = Array.isArray(res.collections) ? res.collections : []
    return (raw as Array<Omit<CollectionInfo, 'stem'> & { stem?: unknown, text?: { stem?: unknown } }>).map(c => ({
      ...c,
      stem: safeParseStemLanguage(c.text?.stem ?? c.stem ?? 'none'),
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

const FIELD_NAME = /^[a-zA-Z_][\w.-]{0,63}$/

export async function createCollection(
  project: PoolProject,
  input: CollectionSchemaInput,
): Promise<{ name: string }> {
  if (!COLLECTION_NAME.test(input.name))
    throw new HttpError(422, 'A collection name is 1 to 64 letters, digits, "_" or "-".')
  const normalizedFields = (input.fields ?? []).map(f => String(f ?? '').trim()).filter(Boolean)
  if (!normalizedFields.length)
    throw new HttpError(422, 'A collection needs at least one searchable text field.')
  if (!FIELD_NAME.test(input.id ?? 'id'))
    throw new HttpError(422, `"${String(input.id)}" cannot be the id field. Use letters, digits, "_", "." or "-", starting with a letter or "_".`)
  const stem = validateStemLanguage(input.stem)

  for (const col of input.columns ?? []) {
    if (!col || !FIELD_NAME.test(String(col.name ?? '')))
      throw new HttpError(422, `Invalid column name "${String(col?.name ?? '')}".`)
    if (!VALID_COLUMN_TYPES.has(String(col.type ?? '')))
      throw new HttpError(422, `Invalid column type "${String(col.type ?? '')}". Supported: int, float, keyword, geo.`)
  }
  for (const vec of input.vectors ?? []) {
    if (!vec || !FIELD_NAME.test(String(vec.name ?? '')))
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
    await engineFetch(`/v1/collections/${encodeURIComponent(input.name)}`, {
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
    return { name: input.name }
  }
  const ns = getMemNamespace(namespace)
  if (ns.collections.has(input.name))
    throw new HttpError(409, `Collection "${input.name}" already exists.`)
  if (ns.max_collections > 0 && ns.collections.size >= ns.max_collections)
    throw new HttpError(402, `Collection quota (${ns.max_collections}) exceeded for namespace "${namespace}".`)
  ns.collections.set(input.name, {
    schema: { ...input, fields: normalizedFields, id: input.id ?? 'id', stem, columns: input.columns ?? [], vectors: input.vectors ?? [] },
    docs: new Map(),
    synonyms: new Map(),
    curations: new Map(),
  })
  return { name: input.name }
}

export async function deleteCollection(project: PoolProject, name: string): Promise<{ dropped: boolean }> {
  const { namespace, key } = await projectEngineKey(project)
  if (isLivePool()) {
    const part = enginePathPart(name, 'collection name')
    const dropped = await ignoreMissing(engineFetch(`/v1/collections/${part}`, { method: 'DELETE', apiKey: key }))
    // Its rules are sets of their own, which a later collection of the same
    // name would otherwise take over: they go even when an earlier try, or the
    // customer's own request, has dropped the collection already.
    for (const kind of RULE_KINDS)
      await ignoreMissing(engineFetch(`/${kind}/${part}`, { method: 'DELETE', apiKey: key }))
    if (!dropped)
      throw new HttpError(404, `Collection "${name}" does not exist.`)
    return { dropped: dropped.dropped === true }
  }
  memCollection(namespace, name)
  return { dropped: getMemNamespace(namespace).collections.delete(name) }
}

/** The largest request the engine reads. */
const MAX_BATCH_BYTES = 32 * 1024 * 1024

/** Giving up on a large batch early would call it failed while the engine stores it. */
const UPLOAD_TIMEOUT_MS = 60_000

export async function upsertDocuments(project: PoolProject, collection: string, documents: Array<Record<string, unknown>>): Promise<UpsertResult> {
  if (!documents.length)
    return { put: 0, failed: 0, refused: 0, errors: [] }
  const { namespace, key } = await projectEngineKey(project)
  // Only the documents that could be affected ask for the collection's id field.
  const dotted = documents.filter(doc => Object.values(doc).some(value => value === '.' || value === '..'))
  if (dotted.length) {
    const idField = isLivePool() ? await idFieldOf({ apiKey: key }, collection) : memCollection(namespace, collection).schema.id ?? 'id'
    if (dotted.some(doc => doc[idField] === '.' || doc[idField] === '..'))
      throw new HttpError(422, 'A document id cannot be "." or "..": no request could address that document.')
  }
  if (!isLivePool())
    return memPutDocuments(namespace, collection, documents)
  const body = `${documents.map(doc => JSON.stringify(doc)).join('\n')}\n`
  if (Buffer.byteLength(body) > MAX_BATCH_BYTES)
    throw new HttpError(413, 'These documents are larger than 32 MB together. Send them in smaller batches.')
  const stored = await engineFetch(`/v1/collections/${enginePathPart(collection, 'collection name')}/documents`, {
    method: 'POST',
    apiKey: key,
    headers: { 'Content-Type': 'application/x-ndjson' },
    body,
    signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
  })
  return {
    put: engineCount(stored.put),
    failed: engineCount(stored.failed ?? 0),
    refused: engineCount(stored.refused ?? 0),
    errors: Array.isArray(stored.errors) ? stored.errors : [],
  }
}

export async function listDocuments(project: PoolProject, collection: string, limit = 20, after = ''): Promise<{ documents: Array<Record<string, unknown>>, next?: string }> {
  const { namespace, key } = await projectEngineKey(project)
  if (isLivePool()) {
    const qs = new URLSearchParams({ limit: String(limit), ...(after ? { after } : {}) })
    const res = await engineResponse(`/v1/collections/${enginePathPart(collection, 'collection name')}/documents?${qs}`, { method: 'GET', apiKey: key })
    const lines = (await res.text()).split('\n').filter(line => line.trim())
    try {
      return { documents: lines.map(line => JSON.parse(line)), next: res.headers.get('x-next') ?? undefined }
    }
    catch {
      throw new HttpError(502, 'The search engine sent documents that could not be read.')
    }
  }
  const col = memCollection(namespace, collection)
  const ids = [...col.docs.keys()].sort()
  const start = after ? ids.findIndex(id => id > after) : 0
  const page = start < 0 ? [] : ids.slice(start, start + limit)
  return {
    documents: page.map(id => col.docs.get(id)!),
    next: page.length === limit && start + limit < ids.length ? page.at(-1) : undefined,
  }
}

/** An export is as large as its collection, so it may take minutes to send. */
const EXPORT_TIMEOUT_MS = 5 * 60_000

/** Every document, one JSON object a line: all of them, or an error. */
export async function exportDocuments(project: PoolProject, collection: string): Promise<BodyInit> {
  const { namespace, key } = await projectEngineKey(project)
  if (!isLivePool())
    return [...memCollection(namespace, collection).docs.values()].map(doc => JSON.stringify(doc)).join('\n')
  // Not page by page: the engine ends a listing when the collection changes under it.
  const res = await engineResponse(`/collections/${enginePathPart(collection, 'collection name')}/documents/export`, { method: 'GET', apiKey: key, signal: AbortSignal.timeout(EXPORT_TIMEOUT_MS) })
  return res.body ?? ''
}

export async function getDocument(project: PoolProject, collection: string, docId: string): Promise<Record<string, unknown>> {
  const docPart = enginePathPart(docId, 'document id')
  const { namespace, key } = await projectEngineKey(project)
  if (isLivePool())
    return await engineFetch(`/v1/collections/${enginePathPart(collection, 'collection name')}/documents/${docPart}`, { apiKey: key })
  const document = memCollection(namespace, collection).docs.get(docId)
  if (!document)
    throw new HttpError(404, `Document "${docId}" not found.`)
  return document
}

export async function deleteDocument(project: PoolProject, collection: string, docId: string): Promise<{ deleted: boolean }> {
  const docPart = enginePathPart(docId, 'document id')
  const { namespace, key } = await projectEngineKey(project)
  if (isLivePool()) {
    await engineFetch(`/v1/collections/${enginePathPart(collection, 'collection name')}/documents/${docPart}`, { method: 'DELETE', apiKey: key })
    return { deleted: true }
  }
  if (!memCollection(namespace, collection).docs.delete(docId))
    throw new HttpError(404, `Document "${docId}" not found.`)
  getMemNamespace(namespace).documents_deleted++
  return { deleted: true }
}

/** Throws a 422 for a search neither API can answer, before it is counted. */
export function checkSearch(query: SearchQueryInput): void {
  if (query.api === 'typesense' && (query.vector || query.hybrid))
    throw new HttpError(422, 'Vector and hybrid search use the native API.')
  if (query.api !== 'typesense' && query.fields?.length)
    throw new HttpError(422, 'The native API searches every text field. Choose the Typesense API to search some of them.')
  for (const near of [query.vector, query.hybrid]) {
    if (!near)
      continue
    if (typeof near.field !== 'string' || !near.field)
      throw new HttpError(422, 'A vector search names the vector `field` to compare with.')
    if (!Array.isArray(near.values) || !near.values.length || near.values.length > 4096 || !near.values.every(value => Number.isFinite(value)))
      throw new HttpError(422, 'A vector search needs `values`: 1 to 4096 numbers.')
    if (near.k !== undefined && (!Number.isInteger(near.k) || near.k < 1 || near.k > 1000))
      throw new HttpError(422, '`k` must be a whole number from 1 to 1000.')
  }
}

export async function searchCollection(project: PoolProject, collection: string, query: SearchQueryInput): Promise<SearchResponse> {
  checkSearch(query)
  const { namespace, key } = await projectEngineKey(project)
  if (isLivePool())
    return await searchLive({ apiKey: key }, collection, query)
  try {
    return memSearch(getMemNamespace(namespace), collection, query)
  }
  catch (error) {
    throw error instanceof HttpError ? new RefusedSearch(error.status, error.message) : error
  }
}

// ---------------------------------------------------------------------------
// Synonyms and curations
//
// The engine keeps rules in named sets that a collection points at. SearchHQ
// gives each collection one set of each kind, named after it, made with its
// first rule. They apply to searches through the Typesense API only.
// ---------------------------------------------------------------------------
const RULE_KINDS = ['synonym_sets', 'curation_sets'] as const
type RuleKind = typeof RULE_KINDS[number]

async function ignoreMissing<T>(request: Promise<T>): Promise<T | null> {
  try {
    return await request
  }
  catch (error) {
    if (error instanceof HttpError && error.status === 404)
      return null
    throw error
  }
}

/** The sets of `kind` a collection points at. Throws a 404 when there is no such collection. */
async function attachedSets(key: string, collection: string, kind: RuleKind): Promise<string[]> {
  const described = await engineFetch(`/collections/${enginePathPart(collection, 'collection name')}`, { method: 'GET', apiKey: key })
  return Array.isArray(described[kind]) ? described[kind].map(String) : []
}

async function listRules<T>(key: string, collection: string, kind: RuleKind): Promise<T[]> {
  if (!(await attachedSets(key, collection, kind)).includes(collection))
    return []
  return (await ignoreMissing(engineList(`/${kind}/${collection}/items`, { method: 'GET', apiKey: key })) ?? []) as T[]
}

const turns = new Map<string, Promise<unknown>>()

/**
 * Run `work` after any other under the same name. A collection's first rule
 * makes its set, and two at once would each make one, the later without the
 * other's rule. The dashboard's API is one process, so this is enough.
 */
async function inTurn<T>(name: string, work: () => Promise<T>): Promise<T> {
  const mine = (turns.get(name) ?? Promise.resolve()).then(work, work)
  turns.set(name, mine)
  try {
    return await mine
  }
  finally {
    if (turns.get(name) === mine)
      turns.delete(name)
  }
}

async function putRule(key: string, collection: string, kind: RuleKind, rule: { id: string }): Promise<void> {
  const path = `/${kind}/${collection}/items/${enginePathPart(rule.id, 'rule id')}`
  const put = () => engineFetch(path, { method: 'PUT', apiKey: key, body: JSON.stringify(rule) })
  if ((await attachedSets(key, collection, kind)).includes(collection) && await ignoreMissing(put()) !== null)
    return
  await inTurn(`${key}/${kind}/${collection}`, async () => {
    // Asked again: the one before may have made the set.
    const attached = await attachedSets(key, collection, kind)
    if (attached.includes(collection) && await ignoreMissing(put()) !== null)
      return
    // A set the collection does not use is left from an earlier one of this
    // name, dropped through the API. It starts over, rather than come back.
    await engineFetch(`/${kind}/${collection}`, { method: 'PUT', apiKey: key, body: JSON.stringify({ items: [rule] }) })
    // Beside any set the customer attached through the API, never instead of it.
    if (!attached.includes(collection))
      await engineFetch(`/collections/${collection}`, { method: 'PATCH', apiKey: key, body: JSON.stringify({ [kind]: [...attached, collection] }) })
  })
}

async function deleteRule(key: string, collection: string, kind: RuleKind, id: string): Promise<void> {
  await engineFetch(`/${kind}/${enginePathPart(collection, 'collection name')}/items/${enginePathPart(id, 'rule id')}`, { method: 'DELETE', apiKey: key })
}

export async function listSynonyms(project: PoolProject, collection: string): Promise<SynonymRule[]> {
  const { namespace, key } = await projectEngineKey(project)
  return isLivePool() ? await listRules(key, collection, 'synonym_sets') : [...memCollection(namespace, collection).synonyms.values()]
}

const MAX_RULE_ITEMS = 100
const MAX_TERM_LENGTH = 200

export async function upsertSynonym(project: PoolProject, collection: string, rule: SynonymRule): Promise<SynonymRule> {
  if (!rule.id || !rule.synonyms?.length)
    throw new HttpError(422, 'A synonym rule requires an id and at least one synonym term.')
  if (rule.synonyms.length > MAX_RULE_ITEMS || [rule.root ?? '', ...rule.synonyms].some(word => word.length > MAX_TERM_LENGTH))
    throw new HttpError(422, `A synonym rule holds at most ${MAX_RULE_ITEMS} terms of ${MAX_TERM_LENGTH} characters each.`)
  enginePathPart(rule.id, 'rule id')
  const { namespace, key } = await projectEngineKey(project)
  if (isLivePool())
    await putRule(key, collection, 'synonym_sets', rule)
  else
    memCollection(namespace, collection).synonyms.set(rule.id, rule)
  return rule
}

export async function deleteSynonym(project: PoolProject, collection: string, id: string): Promise<{ id: string }> {
  const { namespace, key } = await projectEngineKey(project)
  if (isLivePool())
    await deleteRule(key, collection, 'synonym_sets', id)
  else if (!memCollection(namespace, collection).synonyms.delete(id))
    throw new HttpError(404, `Synonym rule "${id}" not found.`)
  return { id }
}

export async function listCurations(project: PoolProject, collection: string): Promise<CurationRule[]> {
  const { namespace, key } = await projectEngineKey(project)
  return isLivePool() ? await listRules(key, collection, 'curation_sets') : [...memCollection(namespace, collection).curations.values()]
}

export async function upsertCuration(project: PoolProject, collection: string, rule: CurationRule): Promise<CurationRule> {
  if (!rule.id || !rule.rule?.query)
    throw new HttpError(422, 'A curation rule requires an id and a rule query.')
  if (rule.rule.query.length > MAX_TERM_LENGTH)
    throw new HttpError(422, `The query of a curation rule has at most ${MAX_TERM_LENGTH} characters.`)
  for (const list of [rule.includes ?? [], rule.excludes ?? []]) {
    if (list.length > MAX_RULE_ITEMS)
      throw new HttpError(422, `A curation rule pins or hides at most ${MAX_RULE_ITEMS} documents each.`)
    if (!list.every(item => item && typeof item === 'object' && typeof item.id === 'string' && item.id))
      throw new HttpError(422, 'Each document a curation rule pins or hides needs its `id`, as text.')
  }
  if (!(rule.includes ?? []).every(item => Number.isInteger(item.position) && item.position >= 1))
    throw new HttpError(422, 'Each pinned document needs a `position`, from 1.')
  enginePathPart(rule.id, 'rule id')
  const { namespace, key } = await projectEngineKey(project)
  if (isLivePool())
    await putRule(key, collection, 'curation_sets', rule)
  else
    memCollection(namespace, collection).curations.set(rule.id, rule)
  return rule
}

export async function deleteCuration(project: PoolProject, collection: string, id: string): Promise<{ id: string }> {
  const { namespace, key } = await projectEngineKey(project)
  if (isLivePool())
    await deleteRule(key, collection, 'curation_sets', id)
  else if (!memCollection(namespace, collection).curations.delete(id))
    throw new HttpError(404, `Curation rule "${id}" not found.`)
  return { id }
}
