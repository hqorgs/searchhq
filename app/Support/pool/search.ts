import type { EngineAccess } from './runtime'
import type { SearchHit, SearchQueryInput, SearchResponse } from './types'
import { HttpError } from '@stacksjs/error-handling'
import { engineCount, engineFetch, enginePathPart } from './runtime'

/**
 * Searches on a live node, through whichever of its APIs the query asks for,
 * answered in one shape (`SearchApi` in types.ts says what differs).
 */
export async function searchLive(access: EngineAccess, collection: string, query: SearchQueryInput): Promise<SearchResponse> {
  const started = performance.now()
  const result = await (query.api === 'typesense' ? searchTypesense(access, collection, query) : searchNative(access, collection, query))
  return { ...result, took_ms: Number((performance.now() - started).toFixed(2)) }
}

type Answer = Omit<SearchResponse, 'took_ms'>

/**
 * The engine refused a search after counting it: it counts one before it
 * looks at the collection or the query, so its counter includes these.
 */
export class RefusedSearch extends HttpError {}

async function search(path: string, init: Parameters<typeof engineFetch>[1]): Promise<Record<string, unknown>> {
  try {
    return await engineFetch(path, init)
  }
  catch (error) {
    // A key it refuses (502 here) and a caller going too fast (429) are not counted.
    if (error instanceof HttpError && error.status >= 400 && error.status < 500 && error.status !== 429)
      throw new RefusedSearch(error.status, error.message)
    throw error
  }
}

async function searchNative(access: EngineAccess, collection: string, query: SearchQueryInput): Promise<Answer> {
  const vector = query.hybrid ?? query.vector
  const res = await search(`/v1/collections/${enginePathPart(collection, 'collection name')}/search`, {
    method: 'POST',
    ...access,
    body: JSON.stringify({
      // With text beside the vector the engine fuses the two, which is `hybrid`.
      q: query.vector && !query.hybrid ? '' : query.q ?? '',
      limit: query.limit ?? 20,
      offset: query.offset ?? 0,
      typos: query.typos,
      filter: query.filter || undefined,
      sort: query.sort || undefined,
      facets: query.facets?.length ? query.facets.join(',') : undefined,
      vector: vector ? { field: vector.field, values: vector.values, k: vector.k } : undefined,
      hybrid: query.hybrid ? { rrf_k: query.hybrid.rrf_k ?? 60 } : undefined,
    }),
  })
  const hits = (Array.isArray(res.hits) ? res.hits : []) as Array<{ document: Record<string, unknown>, score?: Record<string, number>, hybrid_score?: number, vector_distance?: number, curated?: boolean }>
  const idField = hits.length ? await idFieldOf(access, collection) : 'id'
  return {
    found: engineCount(res.found),
    partial: Boolean(res.partial),
    hits: hits.map((hit): SearchHit => ({
      id: String(hit.document[idField] ?? ''),
      score: hit.hybrid_score ?? (hit.vector_distance === undefined ? null : Number((1 - hit.vector_distance).toFixed(6))),
      ...(hit.score ? { ranking: hit.score } : {}),
      ...(hit.curated ? { curated: true } : {}),
      document: hit.document,
    })),
    facets: res.facets ? Object.fromEntries((res.facets as Array<{ column: string, values: Array<{ value: unknown, count: number }> }>)
      .map(facet => [facet.column, facet.values.map(({ value, count }) => ({ value: String(value), count }))])) : undefined,
  }
}

async function searchTypesense(access: EngineAccess, collection: string, query: SearchQueryInput): Promise<Answer> {
  const part = enginePathPart(collection, 'collection name')
  const described = await engineFetch(`/v1/collections/${part}`, { method: 'GET', ...access }) as { id: string, fields: string[] }
  const limit = query.limit ?? 20
  const params = new URLSearchParams({
    q: query.q || '*',
    query_by: (query.fields?.length ? query.fields : described.fields).join(','),
    limit: String(limit),
    offset: String(query.offset ?? 0),
  })
  if (query.typos !== undefined)
    params.set('num_typos', String(query.typos))
  if (query.filter)
    params.set('filter_by', query.filter)
  if (query.sort)
    params.set('sort_by', query.sort)
  if (query.facets?.length)
    params.set('facet_by', query.facets.join(','))
  const res = await search(`/collections/${part}/documents/search?${params}`, { method: 'GET', ...access })
  const hits = (Array.isArray(res.hits) ? res.hits : []) as Array<{ document: Record<string, unknown>, text_match?: number, curated?: boolean }>
  const facets = (Array.isArray(res.facet_counts) ? res.facet_counts : []) as Array<{ field_name: string, counts: Array<{ value: unknown, count: number }> }>
  return {
    found: engineCount(res.found),
    partial: Boolean(res.search_cutoff),
    hits: hits.map((hit): SearchHit => ({
      id: String(hit.document[described.id] ?? hit.document.id ?? ''),
      score: hit.text_match ?? null,
      ...(hit.curated ? { curated: true } : {}),
      document: hit.document,
    })),
    facets: facets.length ? Object.fromEntries(facets.map(facet => [facet.field_name, facet.counts.map(({ value, count }) => ({ value: String(value), count }))])) : undefined,
  }
}

/** A collection may keep its documents' ids in another field than `id`. */
export async function idFieldOf(access: EngineAccess, collection: string): Promise<string> {
  const described = await engineFetch(`/v1/collections/${enginePathPart(collection, 'collection name')}`, { method: 'GET', ...access })
  return String(described.id ?? 'id')
}
