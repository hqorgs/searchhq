import type { EngineNode } from '../fixtures/engine'
import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { engines } from '../../resources/data/engines'
import { ENGINE_BIN, startEngine } from '../fixtures/engine'

/**
 * Every endpoint the comparison pages say SearchHQ has, sent to a real
 * zig-search in the order the page lists them. A row without a request here
 * fails, so none can be added unseen.
 */
interface Try { params?: Record<string, string>, query?: string, body?: unknown }

const REQUESTS: Record<string, Try> = {
  'POST /collections': { body: { name: 'shoes', fields: [{ name: 'title', type: 'string', stem: true, locale: 'en' }, { name: 'price', type: 'int32' }] } },
  'GET /collections/{name}': { params: { name: 'shoes' } },
  'PUT /aliases/{name}': { params: { name: 'live' }, body: { collection_name: 'shoes' } },
  'DELETE /collections/{name}': { params: { name: 'old' } },
  'POST /collections/{name}/documents/import': { params: { name: 'shoes' }, query: '?action=upsert', body: '{"id":"1","title":"Trail shoe","price":90}\n{"id":"2","title":"Road shoe","price":80}' },
  'GET /collections/{name}/documents/export': { params: { name: 'shoes' } },
  'PATCH /collections/{name}/documents/{id}': { params: { name: 'shoes', id: '1' }, body: { price: 95 } },
  'DELETE /collections/{name}/documents': { params: { name: 'shoes' }, query: '?filter_by=price:<85' },
  'GET /collections/{name}/documents/search': { params: { name: 'shoes' }, query: '?q=trail&query_by=title' },
  'POST /multi_search': { body: { searches: [{ collection: 'shoes', q: 'trail', query_by: 'title' }] } },
  'PUT /synonym_sets/{name}': { params: { name: 'shoe-words' }, body: { items: [{ id: 'sneaker', synonyms: ['sneaker', 'shoe'] }] } },
  'PUT /curation_sets/{name}': { params: { name: 'shoe-picks' }, body: { items: [{ id: 'trail', rule: { query: 'trail', match: 'exact' }, includes: [{ id: '1', position: 1 }] }] } },
  'PATCH /collections/{name}': { params: { name: 'shoes' }, body: { synonym_sets: ['shoe-words'], curation_sets: ['shoe-picks'] } },
  'POST /keys': { body: { description: 'Search', actions: ['documents:search'], collections: ['*'] } },
  'PUT /presets/{name}': { params: { name: 'listing' }, body: { value: { query_by: 'title' } } },

  'POST /indexes': { body: { uid: 'books', primaryKey: 'id' } },
  'POST /indexes/{uid}/documents': { params: { uid: 'books' }, body: [{ id: 1, title: 'Search engines', genre: 'science' }] },
  'PUT /indexes/{uid}/documents': { params: { uid: 'books' }, body: [{ id: 1, year: 2020 }] },
  'POST /swap-indexes': { body: [{ indexes: ['books', 'books_next'] }] },
  'POST /indexes/{uid}/search': { params: { uid: 'books_next' }, body: { q: 'search' } },
  'POST /multi-search': { body: { queries: [{ indexUid: 'books_next', q: 'search' }] } },
  // `books` is what was `books_next` until the swap above.
  'POST /indexes/{uid}/facet-search': { params: { uid: 'books' }, body: { facetName: 'genre', facetQuery: 'sci' } },
  'PATCH /indexes/{uid}/settings': { params: { uid: 'books_next' }, body: { sortableAttributes: ['year'] } },
  'PUT /indexes/{uid}/settings/localized-attributes': { params: { uid: 'books_next' }, body: [{ locales: ['eng'], attributePatterns: ['title'] }] },
  'PUT /indexes/{uid}/settings/ranking-rules': { params: { uid: 'books_next' }, body: ['words', 'typo', 'proximity', 'attribute', 'sort', 'exactness'] },
  'PUT /indexes/{uid}/settings/synonyms': { params: { uid: 'books_next' }, body: { text: ['search'] } },
  'GET /tasks/{uid}': { params: { uid: '1' } },
}

describe.skipIf(!ENGINE_BIN)('the endpoints the comparison pages name', () => {
  let node: EngineNode

  const send = async (method: string, path: string, body?: unknown) => {
    const res = await fetch(`${node.url}${path}`, {
      method,
      headers: { 'Authorization': `Bearer ${node.adminKey}`, 'X-TYPESENSE-API-KEY': node.adminKey, 'Content-Type': 'application/json' },
      body: body === undefined || typeof body === 'string' ? body : JSON.stringify(body),
    })
    return { status: res.status, text: await res.text() }
  }

  beforeAll(async () => {
    node = await startEngine()
    await send('POST', '/collections', { name: 'old', fields: [{ name: 'title', type: 'string' }] })
    await send('POST', '/indexes', { uid: 'books_next', primaryKey: 'id' })
    await send('PATCH', '/indexes/books_next/settings', { filterableAttributes: ['genre'] })
    await send('POST', '/indexes/books_next/documents', [{ id: 9, title: 'Atlas', genre: 'science' }])
  }, 30_000)

  afterAll(() => node?.stop())

  for (const engine of engines) {
    it(`answers every ${engine.name} row`, async () => {
      const wrong: string[] = []
      for (const { method, path } of engine.comparison.endpointParity.flatMap(group => group.endpoints)) {
        const request = REQUESTS[`${method} ${path}`]
        if (!request) {
          wrong.push(`${method} ${path} has no request in this test`)
          continue
        }
        const { status, text } = await send(method, `${path.replace(/\{(\w+)\}/g, (_, name) => request.params![name]!)}${request.query ?? ''}`, request.body)
        if (status >= 300 || text.includes('"success":false'))
          wrong.push(`${method} ${path} answered ${status}: ${text.slice(0, 200)}`)
        const { taskUid } = status === 202 ? JSON.parse(text) : { taskUid: undefined }
        if (taskUid !== undefined && !(await send('GET', `/tasks/${taskUid}`)).text.includes('"succeeded"'))
          wrong.push(`${method} ${path}: its task failed`)
      }
      expect(wrong).toEqual([])
    }, 30_000)
  }

  it('has the routes the migration page says are gone answer 404', async () => {
    for (const path of ['synonyms/a', 'overrides/a'])
      expect((await send('PUT', `/collections/shoes/${path}`, {})).status).toBe(404)
  })
})
