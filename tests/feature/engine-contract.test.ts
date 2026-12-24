import type { SearchQueryInput } from '../../app/Support/zigSearchPool'
import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { HttpError } from '@stacksjs/error-handling'
import { refreshDatabase } from '@stacksjs/testing/database'
import Project from '../../app/Models/Project'
import {
  configurePoolRuntime,
  createCollection,
  deleteCollection,
  deleteCuration,
  deleteDocument,
  deleteSynonym,
  exportDocuments,
  listCollections,
  listCurations,
  listDocuments,
  listSynonyms,
  provisionProjectNamespace,
  resetMemoryPool,
  searchCollection,
  upsertCuration,
  upsertDocuments,
  upsertSynonym,
} from '../../app/Support/zigSearchPool'
import { owner } from '../fixtures/accounts'
import { ENGINE_BIN, startEngine } from '../fixtures/engine'

/**
 * One set of expectations, run against the in-memory engine and a real
 * zig-search node. Anything the app relies on the engine for belongs here.
 */
describe.each(ENGINE_BIN ? ['memory', 'zig-search'] : ['memory'])('engine contract: %s', (engine) => {
  let project: any
  let teamId: number
  let stop = async () => {}

  const search = (query: SearchQueryInput) => searchCollection(project, 'shoes', query)
  const ids = async (query: SearchQueryInput) => (await search(query)).hits.map(hit => hit.id)
  const plain = async (query: SearchQueryInput) => (await searchCollection(project, 'plain', query)).hits.map(hit => hit.id)
  const status = async (request: Promise<unknown>): Promise<number> => {
    try {
      await request
      return 200
    }
    catch (error) {
      return error instanceof HttpError ? error.status : 500
    }
  }

  beforeAll(async () => {
    await refreshDatabase()
    resetMemoryPool()
    if (engine === 'zig-search') {
      const node = await startEngine()
      stop = node.stop
      configurePoolRuntime(node)
    }
    teamId = (await owner('Alice')).teamId
    project = await Project.create({ name: 'Contract', slug: 'contract', team_id: teamId })
    // A real node enforces the free plan's 10 searches a second.
    await provisionProjectNamespace(project, 'growth')
    await createCollection(project, {
      name: 'shoes',
      fields: ['title', 'body'],
      stem: 'en',
      columns: [{ name: 'city', type: 'keyword' }, { name: 'price', type: 'int' }],
      vectors: [{ name: 'embedding', dims: 2, metric: 'cosine' }],
    })
    const stored = await upsertDocuments(project, 'shoes', [
      { id: '1', title: 'Red sneaker', body: 'for running', city: 'Paris', price: 60, embedding: [1, 0] },
      { id: '2', title: 'Blue sneaker', body: 'for walking', city: 'Elgin', price: 80, embedding: [0, 1] },
      { id: '3', title: 'Leather boot', body: 'red laces', city: 'New York', price: 120, embedding: [0.9, 0.1] },
      { title: 'No id' },
    ])
    expect(stored).toEqual({ put: 3, failed: 1, refused: 0, errors: [{ line: 4, error: 'NoId' }] })
    await createCollection(project, { name: 'plain', fields: ['title'] })
    await upsertDocuments(project, 'plain', [{ id: '1', title: 'Red sneaker' }, { id: '2', title: 'Blue sneaker' }, { id: '3', title: 'Leather boot' }])
  }, 60_000)

  afterAll(async () => {
    configurePoolRuntime(null)
    await stop()
  })

  it('describes its collections', async () => {
    expect((await listCollections(project)).filter(({ name }) => name === 'shoes')).toMatchObject([{ name: 'shoes', documents: 3, id: 'id', fields: ['title', 'body'], stem: 'en' }])
  })

  it('finds words, prefixes, stems and typos', async () => {
    expect((await ids({ q: 'sneaker' })).sort()).toEqual(['1', '2'])
    expect((await ids({ q: 'sneak' })).sort()).toEqual(['1', '2'])
    expect(await ids({ q: 'red sneaker' })).toEqual(['1'])
    expect(await ids({ q: 'walks' })).toEqual(['2'])
    expect(await ids({ q: 'laether', typos: 1 })).toEqual(['3'])
    expect(await ids({ q: 'leathar', typos: 1 })).toEqual(['3'])
    expect(await ids({ q: 'leathar', typos: 0 })).toEqual([])
    expect((await ids({ q: '' })).sort()).toEqual(['1', '2', '3'])
    expect((await ids({ q: '*' })).sort()).toEqual(['1', '2', '3'])
  })

  it('answers hits, facets and paging in one shape', async () => {
    const page = await search({ q: 'sneaker', facets: ['city', 'price'], sort: 'price', limit: 1, offset: 1 })
    expect(page.found).toBe(2)
    expect(page.hits).toHaveLength(1)
    expect(page.hits[0]).toMatchObject({ id: '2', score: null, ranking: { typos: 0 }, document: { title: 'Blue sneaker' } })
    expect(page.facets!.city!.sort((a, b) => a.value < b.value ? -1 : 1)).toEqual([{ value: 'Elgin', count: 1 }, { value: 'Paris', count: 1 }])
    expect(page.facets!.price!.map(({ value }) => value).sort()).toEqual(['60', '80'])
    expect(page.took_ms).toBeGreaterThan(0)
  })

  it('reads the native filter and sort languages', async () => {
    const filtered = (filter: string) => ids({ q: '', filter, sort: 'price' })
    expect(await filtered('city = Paris')).toEqual(['1'])
    expect(await filtered('city = paris')).toEqual([])
    expect(await filtered('price >= 80 AND NOT city = Elgin')).toEqual(['3'])
    expect(await filtered('city IN [Paris, "New York"] OR price < 70')).toEqual(['1', '3'])
    expect(await filtered('(city = Paris OR city = Elgin) AND price > 60')).toEqual(['2'])
    expect(await filtered('city EXISTS AND city != Paris')).toEqual(['2', '3'])
    expect(await ids({ q: '', sort: '-price' })).toEqual(['3', '2', '1'])
  })

  it('refuses what it cannot do', async () => {
    expect(await status(search({ q: '', filter: 'garbage here' }))).toBeGreaterThanOrEqual(400)
    expect(await status(search({ q: '', filter: 'nope = 1' }))).toBe(422)
    expect(await status(search({ q: '', sort: 'price:asc' }))).toBe(422)
    expect(await status(search({ q: '', facets: ['title'] }))).toBe(422)
    expect(await status(search({ q: 'x', fields: ['title'] }))).toBe(422)
    expect(await status(search({ api: 'typesense', q: 'x', vector: { field: 'embedding', values: [1, 0] } }))).toBe(422)
    expect(await status(search({ vector: { field: 'embedding', values: [1, 0, 0] } }))).toBe(400)
    expect(await status(searchCollection(project, 'missing', { q: 'x' }))).toBe(404)
    expect(await status(createCollection(project, { name: 'my.docs', fields: ['title'] }))).toBe(422)
    expect(await status(createCollection(project, { name: 'a'.repeat(65), fields: ['title'] }))).toBe(422)
    expect(await status(createCollection(project, { name: 'shoes', fields: ['title'] }))).toBe(409)
    expect(await status(deleteDocument(project, 'shoes', 'missing'))).toBe(404)
    expect(await status(deleteCollection(project, 'missing'))).toBe(404)
  })

  it('never lets a document id reach the collection itself', async () => {
    expect(await status(deleteDocument(project, 'shoes', '..'))).toBe(422)
    expect(await status(upsertDocuments(project, 'shoes', [{ id: '..', title: 'x' }]))).toBe(422)
    expect((await listCollections(project)).map(({ name }) => name)).toContain('shoes')
  })

  it('searches by vector and fuses both rankings', async () => {
    const near = await search({ q: 'ignored', vector: { field: 'embedding', values: [1, 0] }, limit: 2 })
    expect(near.hits.map(hit => hit.id)).toEqual(['1', '3'])
    expect(near.hits[0]!.score).toBeCloseTo(1, 2)
    const fused = await search({ q: 'boot', hybrid: { field: 'embedding', values: [1, 0], k: 3, rrf_k: 60 } })
    expect(fused.hits[0]!.id).toBe('3')
    expect(fused.hits[0]!.score).toBeCloseTo(0.5 / 61 + 0.5 / 62, 4)
  })

  it('applies synonyms to Typesense searches', async () => {
    const trainer: SearchQueryInput = { api: 'typesense', q: 'trainer', typos: 0 }
    expect(await listSynonyms(project, 'plain')).toEqual([])
    expect(await plain(trainer)).toEqual([])
    await upsertSynonym(project, 'plain', { id: 'footwear', synonyms: ['trainer', 'sneaker'] })
    await upsertSynonym(project, 'plain', { id: 'wellies', root: 'wellington', synonyms: ['boot'] })
    expect((await plain(trainer)).sort()).toEqual(['1', '2'])
    expect(await plain({ api: 'typesense', q: 'wellington', typos: 0 })).toEqual(['3'])
    expect((await listSynonyms(project, 'plain')).map(rule => rule.id).sort()).toEqual(['footwear', 'wellies'])
    await deleteSynonym(project, 'plain', 'footwear')
    expect(await plain(trainer)).toEqual([])
    expect(await status(deleteSynonym(project, 'plain', 'footwear'))).toBe(404)
    expect(await status(listSynonyms(project, 'missing'))).toBe(404)
    expect(await status(upsertSynonym(project, 'missing', { id: 'x', synonyms: ['a', 'b'] }))).toBe(404)
  })

  it('pins and hides documents in Typesense searches', async () => {
    const boot: SearchQueryInput = { api: 'typesense', q: 'sneaker' }
    await upsertCuration(project, 'plain', { id: 'promo', rule: { query: 'sneaker', match: 'exact' }, includes: [{ id: '3', position: 1 }], excludes: [{ id: '1' }] })
    const curated = await searchCollection(project, 'plain', boot)
    expect(curated.hits.map(hit => hit.id)).toEqual(['3', '2'])
    expect(curated.hits[0]!.curated).toBe(true)
    expect(await listCurations(project, 'plain')).toMatchObject([{ id: 'promo', rule: { query: 'sneaker', match: 'exact' } }])
    await deleteCuration(project, 'plain', 'promo')
    expect((await plain(boot)).sort()).toEqual(['1', '2'])
  })

  // Engines before c444cdf rebuilt a collection without them on its first rule.
  it('keeps a collection\'s vectors, stemming and id field when it is given rules', async () => {
    const make = (name: string) => createCollection(project, { name, id: 'sku', fields: ['title'], stem: 'en', vectors: [{ name: 'embedding', dims: 2 }] })
    const put = (name: string, sku: string) => upsertDocuments(project, name, [{ sku, title: `Walking boot ${sku}`, embedding: [1, 0] }])
    const rules = {
      synonym: (name: string) => upsertSynonym(project, name, { id: 'x', synonyms: ['boot', 'wellington'] }),
      curation: (name: string) => upsertCuration(project, name, { id: 'x', rule: { query: 'boot', match: 'exact' }, excludes: [{ id: 'b' }] }),
    }
    for (const [name, addRule] of Object.entries(rules)) {
      await make(name)
      await put(name, 'a')
      await addRule(name)
      expect(await put(name, 'b')).toMatchObject({ put: 1, failed: 0 })
      const found = async (query: SearchQueryInput) => (await searchCollection(project, name, query)).hits.map(hit => hit.id).sort()
      expect(await found({ q: 'walks' })).toEqual(['a', 'b'])
      expect(await found({ vector: { field: 'embedding', values: [1, 0] } })).toEqual(['a', 'b'])
      expect((await listCollections(project)).find(collection => collection.name === name)).toMatchObject({ id: 'sku', stem: 'en', documents: 2 })
      expect(await found(name === 'synonym' ? { api: 'typesense', q: 'wellington', typos: 0 } : { api: 'typesense', q: 'boot' })).toEqual(name === 'synonym' ? ['a', 'b'] : ['a'])
      await deleteCollection(project, name)
    }
  })

  it('reads the Typesense languages and searches a choice of fields', async () => {
    expect(await ids({ api: 'typesense', q: 'red', fields: ['title'] })).toEqual(['1'])
    expect((await ids({ api: 'typesense', q: 'red' })).sort()).toEqual(['1', '3'])
    const page = await search({ api: 'typesense', q: '', filter: 'city:=[Paris, Elgin] && price:>60', sort: 'price:desc', facets: ['city'] })
    expect(page.hits.map(hit => hit.id)).toEqual(['2'])
    expect(page.facets).toEqual({ city: [{ value: 'Elgin', count: 1 }] })
  })

  it('keeps a dropped collection\'s rules out of the next one of that name', async () => {
    const make = () => createCollection(project, { name: 'reused', fields: ['title'] })
    await make()
    await upsertSynonym(project, 'reused', { id: 'old', synonyms: ['a', 'b'] })
    await deleteCollection(project, 'reused')
    await make()
    await upsertSynonym(project, 'reused', { id: 'new', synonyms: ['c', 'd'] })
    expect((await listSynonyms(project, 'reused')).map(rule => rule.id)).toEqual(['new'])
    await deleteCollection(project, 'reused')
  })

  it('pages and deletes documents', async () => {
    const own = await Project.create({ name: 'Paging', slug: 'paging', team_id: teamId })
    await provisionProjectNamespace(own, 'growth')
    await createCollection(own, { name: 'pages', fields: ['title'] })
    await upsertDocuments(own, 'pages', ['1', '2', '3'].map(id => ({ id, title: `Page ${id}` })))
    const first = await listDocuments(own, 'pages', 2)
    expect(first.documents).toHaveLength(2)
    const rest = await listDocuments(own, 'pages', 2, first.next)
    expect([...first.documents, ...rest.documents].map(doc => doc.id).sort()).toEqual(['1', '2', '3'])
    expect(await deleteDocument(own, 'pages', '1')).toEqual({ deleted: true })
    expect((await listDocuments(own, 'pages')).documents).toHaveLength(2)
  })

  it('exports every document as it was indexed', async () => {
    const own = await Project.create({ name: 'Export', slug: 'export', team_id: teamId })
    await provisionProjectNamespace(own, 'growth')
    await createCollection(own, { name: 'all', fields: ['title'], columns: [{ name: 'place', type: 'geo' }], vectors: [{ name: 'emb', dims: 2 }] })
    const read = async () => await new Response(await exportDocuments(own, 'all')).text()
    expect(await read()).toBe('')
    const documents = Array.from({ length: 1200 }, (_, index) => ({ id: String(index), title: `Größe ${index}`, place: [48.85, 2.35], emb: [0.5, 1], extra: { kept: true } }))
    await upsertDocuments(own, 'all', documents)
    const exported = (await read()).split('\n').map(line => JSON.parse(line))
    expect(exported.sort((a, b) => Number(a.id) - Number(b.id))).toEqual(documents)
    expect(await status(exportDocuments(own, 'missing'))).toBe(404)
  })

  it('says which documents of a batch it refused, by their place in it', async () => {
    const own = await Project.create({ name: 'Rows', slug: 'rows', team_id: teamId })
    await provisionProjectNamespace(own, 'growth')
    await createCollection(own, { name: 'rows', fields: ['title'] })
    expect(await upsertDocuments(own, 'rows', [{ id: '1', title: 'a' }, { title: 'no id' }, { id: '3', title: 'c' }])).toMatchObject({ put: 2, failed: 1, errors: [{ line: 2, error: 'NoId' }] })
  })

  it('says a full plan is a limit, not an outage', async () => {
    const own = await Project.create({ name: 'Full', slug: 'full', team_id: teamId })
    await provisionProjectNamespace(own, 'free')
    for (let n = 0; n < 5; n++)
      await createCollection(own, { name: `filler-${n}`, fields: ['title'] })
    expect(await status(createCollection(own, { name: 'one-too-many', fields: ['title'] }))).toBe(402)
  })
})
