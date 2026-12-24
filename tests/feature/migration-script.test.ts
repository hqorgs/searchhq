import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import type { EngineId } from '../../resources/data/engines'
import { migrationScript } from '../../resources/functions/migrationScript'
import { ENGINE_BIN, startEngine } from '../fixtures/engine'

/** The scripts /migrate/{engine} hands out, run for real between two engines that speak both APIs. */
describe.skipIf(!ENGINE_BIN)('migration scripts', () => {
  type Node = Awaited<ReturnType<typeof startEngine>>
  let source: Node
  let target: Node
  const folder = mkdtempSync(join(tmpdir(), 'searchhq-migrate-'))

  beforeAll(async () => {
    [source, target] = await Promise.all([startEngine(), startEngine()])
  }, 60_000)

  afterAll(async () => {
    await Promise.all([source?.stop(), target?.stop()])
    rmSync(folder, { recursive: true, force: true })
  })

  async function send(node: Node, path: string, init: RequestInit = {}): Promise<string> {
    const response = await fetch(`${node.url}${path}`, { ...init, headers: { 'Authorization': `Bearer ${node.adminKey}`, 'X-TYPESENSE-API-KEY': node.adminKey, 'Content-Type': 'application/json', ...init.headers } })
    const text = await response.text()
    expect(response.ok, `${path}: ${text}`).toBe(true)
    return text
  }

  const call = async (node: Node, path: string, init?: RequestInit) => JSON.parse(await send(node, path, init))

  async function run(from: EngineId, name: string, address = source.url): Promise<{ code: number, output: string }> {
    const script = migrationScript({ from, source: address, target: target.url, name })
    const child = Bun.spawn(['sh', '-c', script], {
      cwd: folder,
      env: { PATH: process.env.PATH, TYPESENSE_API_KEY: source.adminKey, MEILI_API_KEY: source.adminKey, ALGOLIA_APP_ID: 'APP', ALGOLIA_API_KEY: 'algolia-key', SEARCHHQ_ADMIN_KEY: target.adminKey },
      stdout: 'pipe',
      stderr: 'pipe',
    })
    const [out, err, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited])
    return { code, output: `${out}${err}`.trim() }
  }

  it('moves a Typesense collection, and can be run twice', async () => {
    await call(source, '/collections', { method: 'POST', body: JSON.stringify({ name: 'shoes', fields: [{ name: 'title', type: 'string' }, { name: 'price', type: 'int32' }] }) })
    const rows = Array.from({ length: 1200 }, (_, at) => JSON.stringify({ id: String(at), title: `Shoe ${at}`, price: at }))
    await send(source, '/collections/shoes/documents/import?action=create', { method: 'POST', body: rows.join('\n') })
    for (let turn = 0; turn < 2; turn++)
      expect(await run('typesense', 'shoes')).toEqual({ code: 0, output: 'Imported 1200 documents.' })
    expect((await call(target, '/collections/shoes')).num_documents).toBe(1200)
  }, 60_000)

  it('moves every page of a Meilisearch index with its settings', async () => {
    await call(source, '/indexes', { method: 'POST', body: JSON.stringify({ uid: 'books', primaryKey: 'id' }) })
    await call(source, '/indexes/books/settings', { method: 'PATCH', body: JSON.stringify({ filterableAttributes: ['year'] }) })
    await call(source, '/indexes/books/documents', { method: 'POST', body: JSON.stringify(Array.from({ length: 2300 }, (_, at) => ({ id: at, title: `Book ${at}`, year: 1900 + at % 100 }))) })
    expect(await run('meilisearch', 'books')).toEqual({ code: 0, output: 'Copied 2300 documents.' })
    expect((await call(target, '/indexes/books/documents?limit=1')).total).toBe(2300)
    expect((await call(target, '/indexes/books/search', { method: 'POST', body: JSON.stringify({ q: '', filter: 'year = 1950' }) })).hits.length).toBeGreaterThan(0)
  }, 60_000)

  it('keeps the primary key and the vectors of a Meilisearch index, and can be run twice', async () => {
    // Two fields that end in "id": the engine cannot tell which one is the key.
    await call(source, '/indexes', { method: 'POST', body: JSON.stringify({ uid: 'items', primaryKey: 'sku_id' }) })
    await call(source, '/indexes/items/settings', { method: 'PATCH', body: JSON.stringify({ embedders: { shape: { source: 'userProvided', dimensions: 3 } } }) })
    await call(source, '/indexes/items/documents', { method: 'POST', body: JSON.stringify([
      { sku_id: 'a', brand_id: 1, title: 'Ball', _vectors: { shape: [1, 0, 0] } },
      { sku_id: 'b', brand_id: 1, title: 'Cube', _vectors: { shape: [0, 1, 0] } },
      { sku_id: 'c', brand_id: 2, title: 'Cone' },
    ]) })
    for (let turn = 0; turn < 2; turn++)
      expect(await run('meilisearch', 'items')).toEqual({ code: 0, output: 'Copied 3 documents.' })
    expect((await call(target, '/indexes/items')).primaryKey).toBe('sku_id')
    const near = await call(target, '/indexes/items/search', { method: 'POST', body: JSON.stringify({ q: '', vector: [0, 1, 0], hybrid: { embedder: 'shape', semanticRatio: 1 } }) })
    expect(near.hits[0].sku_id).toBe('b')
  }, 60_000)

  it('reads the vectors the way Meilisearch answers with them', async () => {
    const documents = [{ id: 1, title: 'Ball', _vectors: { shape: { embeddings: [[1, 0, 0], [0, 0, 1]], regenerate: true } } }, { id: 2, title: 'Cube', _vectors: { shape: { embeddings: [[0, 1, 0]], regenerate: true } } }]
    const asked: string[] = []
    const meilisearch = Bun.serve({ port: 0, fetch(request) {
      const url = new URL(request.url)
      asked.push(url.search)
      if (url.pathname === '/indexes/solids')
        return Response.json({ uid: 'solids', primaryKey: 'id' })
      if (url.pathname === '/indexes/solids/settings')
        return Response.json({ searchableAttributes: ['title'], distinctAttribute: null, embedders: { shape: { source: 'openAi', model: 'text-embedding-3-small', apiKey: 'XXX' } } })
      const offset = Number(url.searchParams.get('offset') ?? 0)
      return Response.json({ results: documents.slice(offset, offset + Number(url.searchParams.get('limit'))), total: documents.length })
    } })
    try {
      expect(await run('meilisearch', 'solids', meilisearch.url.origin)).toEqual({ code: 0, output: 'Copied 2 documents.' })
    }
    finally {
      await meilisearch.stop(true)
    }
    expect(asked.filter(query => query.includes('limit')).every(query => query.includes('retrieveVectors=true'))).toBe(true)
    expect((await call(target, '/indexes/solids/settings')).embedders.shape).toMatchObject({ source: 'userProvided', dimensions: 3 })
    const near = await call(target, '/indexes/solids/search', { method: 'POST', body: JSON.stringify({ q: '', vector: [0, 1, 0], hybrid: { embedder: 'shape', semanticRatio: 1 } }) })
    expect(near.hits[0].id).toBe(2)
  }, 60_000)

  it('stops when the target refuses the documents, with the reason', async () => {
    await call(source, '/indexes', { method: 'POST', body: JSON.stringify({ uid: 'refused', primaryKey: 'sku' }) })
    await call(source, '/indexes/refused/documents', { method: 'POST', body: JSON.stringify([{ sku: 'a', title: 'Ball' }]) })
    // An index somebody made there before, with another key.
    await call(target, '/indexes', { method: 'POST', body: JSON.stringify({ uid: 'refused', primaryKey: 'code' }) })
    await call(target, '/indexes/refused/documents', { method: 'POST', body: JSON.stringify([{ code: 'z', title: 'Cone' }]) })
    const { code, output } = await run('meilisearch', 'refused')
    expect(code).not.toBe(0)
    expect(output).toContain('failed: ')
    expect(output).not.toContain('Copied')
  }, 60_000)

  it('moves the records and settings of an Algolia index, and can be run twice', async () => {
    const records = Array.from({ length: 1500 }, (_, at) => ({ objectID: `shoe-${at}`, title: `Shoe ${at}`, brand: at % 2 ? 'Acme' : 'Bolt', popularity: at, ...(at === 7 ? { _geoloc: { lat: 48.8567, lng: 2.3508 } } : {}) }))
    const keys = new Set<string>()
    const algolia = Bun.serve({ port: 0, async fetch(request) {
      keys.add(`${request.headers.get('x-algolia-application-id')} ${request.headers.get('x-algolia-api-key')}`)
      const { pathname } = new URL(request.url)
      if (pathname === '/1/indexes/prod_SHOES/settings')
        return Response.json({ searchableAttributes: ['title, brand', 'unordered(description)'], attributesForFaceting: ['searchable(brand)', 'filterOnly(popularity)', 'title'], customRanking: ['desc(popularity)'] })
      if (request.method !== 'POST' || pathname !== '/1/indexes/prod_SHOES/browse')
        return new Response('{"message":"Index does not exist"}', { status: 404 })
      const { cursor = '0', hitsPerPage } = await request.json() as { cursor?: string, hitsPerPage?: number }
      // The page size belongs to the first request; the cursor keeps it.
      expect(hitsPerPage === undefined).toBe(cursor !== '0')
      const next = Number(cursor) + 1000
      return Response.json({ hits: records.slice(Number(cursor), next), ...(next < records.length ? { cursor: String(next) } : {}) })
    } })
    try {
      expect((await run('algolia', 'nothing-here', algolia.url.origin)).code).not.toBe(0)
      for (let turn = 0; turn < 2; turn++)
        expect(await run('algolia', 'prod_SHOES', algolia.url.origin)).toEqual({ code: 0, output: 'Copied 1500 records.' })
    }
    finally {
      await algolia.stop(true)
    }
    expect([...keys]).toEqual(['APP algolia-key'])
    expect(await call(target, '/indexes/prod_SHOES/settings')).toMatchObject({
      searchableAttributes: ['title', 'brand', 'description'],
      filterableAttributes: ['_geo', 'brand', 'popularity', 'title'],
      sortableAttributes: ['_geo', 'popularity'],
    })
    const search = (body: object) => call(target, '/indexes/prod_SHOES/search', { method: 'POST', body: JSON.stringify(body) })
    // The custom ranking settles equal matches, and is there to filter and sort by.
    expect((await search({ q: 'shoe', limit: 1 })).hits[0].objectID).toBe('shoe-1499')
    expect((await search({ q: 'shoe', filter: 'brand = Acme AND popularity < 100', sort: ['popularity:asc'], facets: ['brand'], limit: 1 }))).toMatchObject({ estimatedTotalHits: 50, hits: [{ objectID: 'shoe-1' }], facetDistribution: { brand: { Acme: 50 } } })
    expect((await search({ q: '', filter: '_geoRadius(48.85, 2.35, 5000)' })).hits[0].objectID).toBe('shoe-7')
  }, 60_000)

  it('stops with an error when the source has no such collection', async () => {
    for (const from of ['typesense', 'meilisearch'] as const)
      expect((await run(from, 'nothing-here')).code).not.toBe(0)
  }, 30_000)
})
