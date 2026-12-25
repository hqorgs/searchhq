import type { KeyAction } from '../../app/Support/apiKeys'

/**
 * The engine's endpoints as /api/openapi.json and /docs/api-reference describe
 * them: the parts of zig-search's three APIs a project key can use. The engine
 * publishes no description of its own, so this is written by hand, and
 * tests/feature/openapi.test.ts sends every `example` here to a real engine,
 * in this order, with a key that has only the `action` it names.
 */
export interface EngineOperation {
  method: 'get' | 'post' | 'put' | 'patch' | 'delete'
  path: string
  api: 'Native API' | 'Typesense API' | 'Meilisearch API'
  summary: string
  /** What the key must be allowed to do; without one no key is needed. */
  action?: KeyAction
  /** Values for the path's parameters, and what is sent. */
  example: { params?: Record<string, string>, query?: Record<string, string | number>, body?: unknown }
  /** Descriptions of the query parameters. */
  query?: Record<string, string>
  /** A JSON body unless this names another type. */
  contentType?: string
  /** What a success looks like. */
  returns: string
  success?: number
}

const streets = { collection: 'streets' }
const products = { collection: 'products' }

export const engineOperations: EngineOperation[] = [
  { method: 'get', path: '/health', api: 'Native API', summary: 'Whether the engine is up', example: {}, returns: 'The engine is up' },

  { method: 'put', path: '/v1/collections/{collection}', api: 'Native API', action: 'collections:write', summary: 'Create a collection', example: { params: streets, body: { fields: ['name', 'city'], columns: [{ name: 'city', type: 'keyword' }, { name: 'country', type: 'keyword' }, { name: 'length', type: 'int' }] } }, returns: 'The collection as created', success: 201 },
  { method: 'get', path: '/v1/collections', api: 'Native API', action: 'collections:read', summary: 'List collections', example: {}, returns: 'Every collection of the project' },
  { method: 'get', path: '/v1/collections/{collection}', api: 'Native API', action: 'collections:read', summary: 'Describe a collection', example: { params: streets }, returns: 'Its schema and document count' },
  { method: 'post', path: '/v1/collections/{collection}/documents', api: 'Native API', action: 'documents:write', summary: 'Add or replace documents, one JSON object per line', contentType: 'application/x-ndjson', example: { params: streets, body: '{"id":"1","name":"Hopeman Close","city":"Elgin","country":"GB","length":120}\n{"id":"2","name":"Hopeman Crescent","city":"Elgin","country":"GB","length":240}' }, returns: 'How many were stored, and the rows that were not' },
  { method: 'get', path: '/v1/collections/{collection}/documents', api: 'Native API', action: 'documents:read', summary: 'List documents, one JSON object per line', query: { limit: 'How many to return, 1,000 when left out and 10,000 at most', after: 'Where to carry on: the `X-Next` header of the answer before' }, example: { params: streets, query: { limit: 100 } }, returns: 'The documents, with how many in `X-Count` and, when there are more, `X-Next`' },
  { method: 'get', path: '/v1/collections/{collection}/documents/{id}', api: 'Native API', action: 'documents:read', summary: 'Fetch one document', example: { params: { ...streets, id: '1' } }, returns: 'The document' },
  { method: 'post', path: '/v1/collections/{collection}/search', api: 'Native API', action: 'search', summary: 'Search a collection by text, filter, vector or both', example: { params: streets, body: { q: 'hopeman c', filter: 'country = GB', sort: '-length', facets: 'city', typos: 1, offset: 0, limit: 10, timeout_ms: 250 } }, returns: 'Hits with their scores, the facets asked for, and whether the deadline cut the search short (`partial`)' },
  { method: 'get', path: '/v1/collections/{collection}/search', api: 'Native API', action: 'search', summary: 'Search with a URL', query: { q: 'The text to search for', filter: 'A filter expression', sort: 'Columns, comma separated; a leading - sorts descending', facets: 'Columns to count values of, comma separated', limit: 'How many hits to return' }, example: { params: streets, query: { q: 'hopeman', filter: 'country = GB', sort: '-length', facets: 'city', limit: 5 } }, returns: 'The same answer as the POST form' },
  { method: 'put', path: '/v1/aliases/{alias}', api: 'Native API', action: 'aliases:write', summary: 'Point an alias at a collection, in one step', example: { params: { alias: 'live' }, body: { collection: 'streets' } }, returns: 'The alias' },
  { method: 'get', path: '/v1/aliases', api: 'Native API', action: 'collections:read', summary: 'List aliases', example: {}, returns: 'Every alias of the project' },
  { method: 'delete', path: '/v1/collections/{collection}/documents/{id}', api: 'Native API', action: 'documents:write', summary: 'Delete one document', example: { params: { ...streets, id: '2' } }, returns: 'The document is gone' },

  { method: 'post', path: '/collections', api: 'Typesense API', action: 'collections:write', summary: 'Create a collection from a Typesense schema', example: { body: { name: 'products', fields: [{ name: 'name', type: 'string' }, { name: 'brand', type: 'string', facet: true }, { name: 'price', type: 'float' }] } }, returns: 'The collection as created', success: 201 },
  { method: 'post', path: '/collections/{collection}/documents/import', api: 'Typesense API', action: 'documents:write', summary: 'Import documents, one JSON object per line', contentType: 'text/plain', query: { action: '`create`, `upsert`, `update` or `emplace`' }, example: { params: products, query: { action: 'upsert' }, body: '{"id":"1","name":"Trail runner","brand":"Acme","price":89}\n{"id":"2","name":"Road runner","brand":"Acme","price":99}' }, returns: 'One result per line, in order' },
  { method: 'get', path: '/collections/{collection}/documents/search', api: 'Typesense API', action: 'search', summary: 'Search a collection', query: { q: 'The text to search for', query_by: 'Fields to search, comma separated', filter_by: 'A Typesense filter', sort_by: 'Fields to sort by', facet_by: 'Fields to count values of', num_typos: 'Typos to allow, 0 to 2', per_page: 'Hits per page' }, example: { params: products, query: { q: 'runer', query_by: 'name', filter_by: 'price:<95', sort_by: 'price:asc', facet_by: 'brand', num_typos: 1, per_page: 10 } }, returns: 'A Typesense search result' },
  { method: 'post', path: '/multi_search', api: 'Typesense API', action: 'search', summary: 'Run several searches in one request', example: { body: { searches: [{ collection: 'products', q: 'trail', query_by: 'name' }, { collection: 'products', q: 'road', query_by: 'name' }] } }, returns: 'One result per search, in order' },
  { method: 'get', path: '/collections/{collection}/documents/export', api: 'Typesense API', action: 'documents:read', summary: 'Export every document, one JSON object per line', example: { params: products }, returns: 'The documents' },
  { method: 'put', path: '/synonym_sets/{set}', api: 'Typesense API', action: 'synonyms:write', summary: 'Create or replace a set of synonyms', example: { params: { set: 'products' }, body: { items: [{ id: 'sneaker', synonyms: ['sneaker', 'runner'] }] } }, returns: 'The set' },
  { method: 'put', path: '/curation_sets/{set}', api: 'Typesense API', action: 'curation:write', summary: 'Create or replace a set of curation rules', example: { params: { set: 'products' }, body: { items: [{ id: 'spring-sale', rule: { query: 'runner', match: 'exact' }, includes: [{ id: '2', position: 1 }], excludes: [{ id: '1' }] }] } }, returns: 'The set' },
  { method: 'patch', path: '/collections/{collection}', api: 'Typesense API', action: 'collections:write', summary: 'Change a collection\'s schema, or the sets it uses', example: { params: products, body: { synonym_sets: ['products'], curation_sets: ['products'] } }, returns: 'What was changed' },

  { method: 'post', path: '/indexes/{index}/documents', api: 'Meilisearch API', action: 'documents:write', summary: 'Add or replace documents, creating the index if it is new', example: { params: { index: 'articles' }, body: [{ id: 1, title: 'Trail running shoes' }, { id: 2, title: 'Road running shoes' }] }, returns: 'The task, already finished', success: 202 },
  { method: 'post', path: '/indexes/{index}/search', api: 'Meilisearch API', action: 'search', summary: 'Search an index', example: { params: { index: 'articles' }, body: { q: 'running shoes', limit: 20, attributesToHighlight: ['title'] } }, returns: 'A Meilisearch search result' },
  { method: 'patch', path: '/indexes/{index}/settings', api: 'Meilisearch API', action: 'collections:write', summary: 'Change an index\'s settings', example: { params: { index: 'articles' }, body: { filterableAttributes: ['title'], synonyms: { trainers: ['shoes'] } } }, returns: 'The task, already finished', success: 202 },

  { method: 'delete', path: '/v1/collections/{collection}', api: 'Native API', action: 'collections:write', summary: 'Delete a collection and its documents', example: { params: products }, returns: 'The collection is gone' },
]

export type JsonSchema = Record<string, unknown>

/** A schema for a value like this one. */
function schemaOf(value: unknown): JsonSchema {
  if (Array.isArray(value))
    return { type: 'array', items: value.length > 0 ? schemaOf(value[0]) : {} }
  if (value && typeof value === 'object')
    return { type: 'object', properties: Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, schemaOf(entry)])) }
  return { type: typeof value === 'number' ? (Number.isInteger(value) ? 'integer' : 'number') : typeof value }
}

const SECURITY = {
  'Native API': [{ ProjectKey: [] }, { ProjectKeyHeader: [] }],
  'Typesense API': [{ TypesenseKey: [] }],
  'Meilisearch API': [{ ProjectKey: [] }],
}

/** The operations as OpenAPI paths. */
export function engineOpenApiPaths(): Record<string, Record<string, unknown>> {
  const paths: Record<string, Record<string, unknown>> = {}
  for (const operation of engineOperations) {
    const { action, example, method, path } = operation
    const names = [...path.matchAll(/\{(\w+)\}/g)].map(match => match[1]!)
    const type = operation.contentType ?? 'application/json'
    paths[path] = {
      ...paths[path],
      [method]: {
        operationId: `engine_${method}_${path.replace(/\W+/g, '_').replace(/^_|_$/g, '')}`,
        tags: [operation.api],
        summary: operation.summary,
        ...(action ? { description: `Needs a key with the \`${action}\` action. An admin key has every action.` } : {}),
        security: action ? SECURITY[operation.api] : [],
        parameters: [
          ...names.map(name => ({ name, in: 'path', required: true, schema: { type: 'string' }, example: example.params?.[name] })),
          ...Object.entries(operation.query ?? {}).map(([name, description]) => ({ name, in: 'query', required: name === 'q' || name === 'query_by', description, schema: schemaOf(example.query?.[name] ?? ''), example: example.query?.[name] })),
        ],
        ...(example.body === undefined ? {} : { requestBody: { required: true, content: { [type]: { schema: schemaOf(example.body), example: example.body } } } }),
        responses: {
          [operation.success ?? 200]: { description: operation.returns },
          ...(action ? { 401: { description: 'No key, or one the engine does not know' }, 403: { description: 'The key may not do this' }, 429: { description: 'Over the project\'s searches a second' } } : {}),
        },
      },
    }
  }
  return paths
}
