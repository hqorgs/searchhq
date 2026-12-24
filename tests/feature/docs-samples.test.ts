import type { EngineNode } from '../fixtures/engine'
import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { docPages } from '../../resources/data/docs'
import { features } from '../../resources/data/features'
import { ENGINE_BIN, startEngine } from '../fixtures/engine'

/**
 * Sends every request in the docs and on the feature pages to a real
 * zig-search. A sample nobody runs is wrong sooner or later: six were.
 */
interface SampleRequest { method: string, path: string, headers: Record<string, string>, body: string }

const REQUEST_LINE = /^(GET|PUT|POST|PATCH|DELETE) (\/\S+)$/

/** A sample's requests: a request line, headers, an optional blank line, a body up to the next request. */
function requestsIn(code: string): SampleRequest[] {
  const requests: SampleRequest[] = []
  let inBody = false
  for (const line of code.split('\n')) {
    const start = REQUEST_LINE.exec(line)
    const header = /^([\w-]+): (.+)$/.exec(line)
    const current = requests.at(-1)
    if (start) {
      requests.push({ method: start[1]!, path: start[2]!, headers: {}, body: '' })
      inBody = false
    }
    else if (current && !inBody && header) {
      current.headers[header[1]!] = header[2]!
    }
    else if (current) {
      inBody = true
      current.body += `${line}\n`
    }
  }
  return requests.map(request => ({ ...request, body: request.body.trim() }))
}

function projectFor(code: string): string {
  if (/^PUT \/(?:v1\/collections|aliases)\//.test(code))
    return 'empty'
  return code.includes('"embedder"') ? 'meilisearch' : 'features'
}

// Asks a cluster about itself; a single node has no such answer.
const NEEDS_CLUSTER = /^\/v1\/raft\//

describe.skipIf(!ENGINE_BIN)('documented requests on a real engine', () => {
  let node: EngineNode

  const root = async (method: string, path: string, body: unknown, namespace?: string) => {
    const res = await fetch(`${node.url}${path}`, {
      method,
      headers: { 'Authorization': `Bearer ${node.adminKey}`, 'Content-Type': 'application/json', ...(namespace ? { 'X-Namespace': namespace } : {}) },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    })
    const text = await res.text()
    if (!res.ok)
      throw new Error(`${method} ${path} answered ${res.status}: ${text}`)
  }

  const project = async (namespace: string) => {
    await root('PUT', `/v1/namespaces/${namespace}`, {})
    await root('POST', '/keys', { value: `${namespace}-admin-key`, actions: ['*'], collections: ['*'] }, namespace)
    await root('POST', '/keys', { value: `${namespace}-search-key`, actions: ['documents:search'], collections: ['*'] }, namespace)
  }

  const send = async (namespace: string, request: SampleRequest) => {
    const headers = Object.fromEntries(Object.entries(request.headers).map(([name, value]) => [name, value
      .replace('$ZIG_SEARCH_ADMIN_KEY', node.adminKey)
      .replace('$SEARCHHQ_ADMIN_KEY', `${namespace}-admin-key`)
      .replace(/\$SEARCHHQ_SEARCH_KEY|searchhq_pk_\S+/, `${namespace}-search-key`)]))
    const keyed = Object.keys(headers).some(name => /^(?:authorization|x-typesense-api-key)$/i.test(name))
    const res = await fetch(`${node.url}${request.path}`, {
      method: request.method,
      headers: { 'Content-Type': 'application/json', ...(keyed ? {} : { Authorization: `Bearer ${namespace}-admin-key` }), ...headers },
      body: request.body || undefined,
    })
    return { status: res.status, text: await res.text() }
  }

  const found = (text: string): number => {
    const body = JSON.parse(text)
    const answer = body.results?.[0] ?? body
    return Number(answer.found ?? answer.estimatedTotalHits)
  }

  const expectWorks = async (namespace: string, code: string, where: string) => {
    for (const request of requestsIn(code)) {
      if (NEEDS_CLUSTER.test(request.path))
        continue
      const { status, text } = await send(namespace, request)
      expect(status, `${where}: ${request.method} ${request.path} answered ${text}`).toBeLessThan(300)
      if (/\/search(?:\?|$)|\/multi_search$/.test(request.path))
        expect(found(text), `${where}: ${request.path} finds nothing: ${text}`).toBeGreaterThan(0)
    }
  }

  beforeAll(async () => {
    node = await startEngine()
    await project('docs')
    await root('PUT', '/v1/collections/streets_v2026_12', { fields: ['name'] }, 'docs')
    // Snapshots are the root key's, which works in the default namespace.
    await root('PUT', '/v1/collections/streets', { fields: ['name'] })
    await root('POST', '/v1/collections/streets/documents', { id: '1', name: 'Hopeman Close' })

    await project('features')
    const field = (name: string, type: string, facet = false) => ({ name, type, facet, optional: true })
    await root('POST', '/collections', {
      name: 'products',
      fields: [field('name', 'string'), field('description', 'string'), field('brand', 'string', true), field('color', 'string', true), field('product_id', 'string', true), field('price', 'float'), field('popularity', 'int32')],
    }, 'features')
    await root('POST', '/collections/products/documents/import?action=upsert', '{"id":"7","name":"running shoes","description":"light","brand":"Acme","color":"red","product_id":"p7","price":80,"popularity":9}', 'features')
    await root('PUT', '/v1/collections/articles', { fields: ['title'], columns: [{ name: 'lang', type: 'keyword' }], vectors: [{ name: 'embedding', dims: 3, metric: 'cosine' }] }, 'features')
    await root('POST', '/v1/collections/articles/documents', { id: '1', title: 'How to reset my password', lang: 'en', embedding: [0.1, 0, 0.9] }, 'features')
    // An index as the Meilisearch API makes it, where vectors belong to a named embedder.
    await project('meilisearch')
    await root('PATCH', '/indexes/articles/settings', { embedders: { default: { source: 'userProvided', dimensions: 3 } } }, 'meilisearch')
    await root('POST', '/indexes/articles/documents', [{ id: 1, title: 'How to reset my password', _vectors: { default: [0.1, 0, 0.9] } }], 'meilisearch')
    // Where the examples that make a collection or an alias of a name already used above run.
    await project('empty')
    await root('POST', '/collections', { name: 'products_2026_12_16', fields: [field('name', 'string')] }, 'empty')
    await root('PATCH', '/indexes/stores/settings', { filterableAttributes: ['_geo'], sortableAttributes: ['_geo'] }, 'features')
    await root('POST', '/indexes/stores/documents', [{ id: 1, name: 'coffee bar', _geo: { lat: 48.857, lng: 2.352 } }], 'features')
  }, 30_000)

  afterAll(() => node.stop())

  it('reads requests out of a sample', () => {
    expect(requestsIn('PUT /a\nX-Key: 1\n\n{"b":1}\n\nGET /c?d=e')).toEqual([
      { method: 'PUT', path: '/a', headers: { 'X-Key': '1' }, body: '{"b":1}' },
      { method: 'GET', path: '/c?d=e', headers: {}, body: '' },
    ])
  })

  it('runs every request in the docs', async () => {
    for (const page of docPages) {
      for (const section of page.sections)
        await expectWorks('docs', section.code ?? '', `${page.slug} / ${section.heading}`)
    }
  })

  for (const feature of features) {
    const code = feature.example?.code ?? ''
    if (requestsIn(code).length)
      it(`runs the example of ${feature.slug}`, () => expectWorks(projectFor(code), code, feature.slug))
  }
})
