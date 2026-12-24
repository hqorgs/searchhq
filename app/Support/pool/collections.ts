import type { PoolProject } from './namespaces'
import type { CollectionInfo, CollectionSchemaInput, CurationRule, SearchQueryInput, SearchResponse, SynonymRule } from './types'
import { Buffer } from 'node:buffer'
import { HttpError } from '@stacksjs/error-handling'
import { getMemNamespace, memSearch } from './memory'
import { projectEngineKey } from './namespaces'
import { ENGINE_FETCH_TIMEOUT_MS, engineError, engineFetch, getPoolRuntime, isLivePool } from './runtime'
import { safeParseStemLanguage, validateStemLanguage } from './stemming'

const VALID_COLUMN_TYPES = new Set(['int', 'float', 'keyword', 'geo'])
const VALID_VECTOR_METRICS = new Set(['cosine', 'dot', 'l2'])
const VALID_VECTOR_QUANTIZATIONS = new Set(['int8', 'binary'])

export async function listCollections(project: PoolProject): Promise<CollectionInfo[]> {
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
  project: PoolProject,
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
  project: PoolProject,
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
  project: PoolProject,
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
  project: PoolProject,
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
  project: PoolProject,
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
  project: PoolProject,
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
  project: PoolProject,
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
  project: PoolProject,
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
  project: PoolProject,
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
  project: PoolProject,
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
  project: PoolProject,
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
  project: PoolProject,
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
  project: PoolProject,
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
