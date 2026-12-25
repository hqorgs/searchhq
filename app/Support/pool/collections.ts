import type { PoolProject } from './namespaces'
import type { CollectionInfo, CollectionSchemaInput, SearchQueryInput, SearchResponse, UpsertResult } from './types'
import { HttpError } from '@stacksjs/error-handling'
import { getMemNamespace, memCollection, memPutDocuments, memSearch } from './memory'
import { projectEngineKey } from './namespaces'
import { ignoreMissing, RULE_KINDS } from './rules'
import { engineCount, engineFetch, enginePathPart, engineResponse, isLivePool } from './runtime'
import { COLUMN_TYPES, FIELD_NAME } from './schema'
import { idFieldOf, RefusedSearch, searchLive } from './search'
import { safeParseStemLanguage, validateStemLanguage } from './stemming'

/** The engine's rule for collection, alias and rule set names. */
export const COLLECTION_NAME = /^[\w-]{1,64}$/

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
    ...(c.schema.vectors?.length ? { vectors: c.schema.vectors } : {}),
  }))
}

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
    if (!COLUMN_TYPES.includes(col.type))
      throw new HttpError(422, `Invalid column type "${String(col.type ?? '')}". Supported: ${COLUMN_TYPES.join(', ')}.`)
  }
  if (new Set((input.columns ?? []).map(column => column.name)).size !== (input.columns ?? []).length)
    throw new HttpError(422, 'Two columns have the same name.')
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
        ...(stem !== 'none' || input.text ? { text: { ...input.text, stem } } : {}),
        columns: input.columns ?? [],
        vectors: input.vectors ?? [],
      }),
    })
    return { name: input.name }
  }
  const ns = getMemNamespace(namespace)
  if ([...ns.collections.keys()].some(name => name.toLowerCase() === input.name.toLowerCase()) || ns.aliases.has(input.name))
    throw new HttpError(409, `There is a collection or alias "${input.name}" already.`)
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
  const ns = getMemNamespace(namespace)
  // Its own name only: an alias is not a collection to drop.
  if (!ns.collections.delete(name))
    throw new HttpError(404, `Collection "${name}" does not exist.`)
  for (const [alias, collection] of ns.aliases) {
    if (collection === name)
      ns.aliases.delete(alias)
  }
  return { dropped: true }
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
