import type { SearchQueryInput } from '../../app/Support/zigSearchPool'
import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { HttpError } from '@stacksjs/error-handling'
import { refreshDatabase } from '@stacksjs/testing/database'
import Project from '../../app/Models/Project'
import {
  changeSchema,
  configurePoolRuntime,
  copyDocuments,
  createCollection,
  deleteAlias,
  deleteCollection,
  deleteCuration,
  deleteDocument,
  deleteDocumentsWhere,
  deletePreset,
  deleteStopwords,
  deleteSynonym,
  exportDocuments,
  importRules,
  listAliases,
  listCollections,
  listCurations,
  listDocuments,
  listPresets,
  listStopwords,
  listSynonyms,
  namespaceCounters,
  projectEngineKey,
  provisionProjectNamespace,
  putAlias,
  putPreset,
  putStopwords,
  resetMemoryPool,
  searchCollection,
  startCopy,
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

  it('counts the searches it answered, not those it refused', async () => {
    const counted = async () => (await namespaceCounters()).get(namespace)!.searches
    const { namespace } = await projectEngineKey(project)
    const before = await counted()
    expect(await status(search({ q: '', filter: 'nope = 1' }))).toBe(422)
    expect(await status(searchCollection(project, 'missing', { q: 'x' }))).toBe(404)
    expect(await status(search({ api: 'typesense', q: '', filter: 'nope:=1' }))).toBeGreaterThanOrEqual(400)
    expect(await counted()).toBe(before)
    await search({ q: 'boot' })
    await search({ api: 'typesense', q: 'boot' })
    expect(await counted()).toBe(before + 2)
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

  it('applies synonyms and curations to native searches', async () => {
    const trainer: SearchQueryInput = { q: 'trainer', typos: 0 }
    expect(await plain(trainer)).toEqual([])
    await upsertSynonym(project, 'plain', { id: 'native', synonyms: ['trainer', 'sneaker'] })
    expect((await plain(trainer)).sort()).toEqual(['1', '2'])
    await deleteSynonym(project, 'plain', 'native')
    expect(await plain(trainer)).toEqual([])

    await upsertCuration(project, 'plain', { id: 'native', rule: { query: 'sneaker', match: 'exact' }, includes: [{ id: '3', position: 1 }], excludes: [{ id: '1' }] })
    const curated = await searchCollection(project, 'plain', { q: 'sneaker' })
    expect(curated.hits.map(hit => hit.id)).toEqual(['3', '2'])
    expect(curated.hits.map(hit => Boolean(hit.curated))).toEqual([true, false])
    await deleteCuration(project, 'plain', 'native')
    expect((await plain({ q: 'sneaker' })).sort()).toEqual(['1', '2'])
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

  it('refuses pages further than it goes', async () => {
    expect(await status(search({ q: 'x', limit: 1000, offset: 10_000 }))).toBe(200)
    expect(await status(search({ q: 'x', limit: 1001 }))).toBe(400)
    expect(await status(search({ q: 'x', offset: 10_001 }))).toBe(400)
    expect(await status(search({ q: 'x', typos: 3 }))).toBe(400)
    expect(await status(search({ api: 'typesense', q: 'x', limit: 250, offset: 9751 }))).toBe(200)
    expect(await status(search({ api: 'typesense', q: 'x', limit: 251 }))).toBe(422)
    expect(await status(search({ api: 'typesense', q: 'x', offset: 100_000 }))).toBe(422)
    expect(await status(createCollection(project, { name: 'SHOES', fields: ['title'] }))).toBe(409)
    expect(await status(createCollection(project, { name: 'twice', fields: ['title'], columns: [{ name: 'a', type: 'int' }, { name: 'a', type: 'float' }] }))).toBe(422)
  })

  describe('a collection that changes', () => {
    let own: any
    const find = async (query: SearchQueryInput, collection = 'boots') => (await searchCollection(own, collection, query)).hits.map(hit => hit.id).sort()
    const described = async (name = 'boots') => (await listCollections(own)).find(collection => collection.name === name)

    beforeAll(async () => {
      own = await Project.create({ name: 'Changes', slug: 'changes', team_id: teamId })
      await provisionProjectNamespace(own, 'growth')
      await createCollection(own, { name: 'boots', id: 'sku', fields: ['title'], stem: 'en', columns: [{ name: 'price', type: 'int' }, { name: 'kind', type: 'keyword' }], vectors: [{ name: 'embedding', dims: 2 }] })
      await upsertDocuments(own, 'boots', [
        { sku: 'a', title: 'Walking boot', brand: 'Acme', price: 10, kind: 'hiking', tags: ['red', 'warm'], embedding: [1, 0] },
        { sku: 'b', title: 'City boot', brand: 'Globex', price: 20, kind: 'town', tags: ['warm'], embedding: [0, 1] },
        { sku: 'c', title: 'Rain boot', brand: 'Acme', price: 30, kind: 'town', embedding: [1, 1] },
      ])
      await upsertSynonym(own, 'boots', { id: 'wellies', synonyms: ['boot', 'wellington'] })
      await upsertCuration(own, 'boots', { id: 'rain', rule: { query: 'rain', match: 'exact' }, includes: [{ id: 'a', position: 1 }] })
    }, 60_000)

    it('indexes what its documents already hold when it gets new fields', async () => {
      expect(await status(searchCollection(own, 'boots', { q: '', filter: 'brand = Acme' }))).toBe(422)
      const after = await changeSchema(own, 'boots', { fields: ['title', 'brand'], columns: [{ name: 'kind', type: 'keyword' }, { name: 'price', type: 'float' }, { name: 'brand', type: 'keyword' }, { name: 'tags', type: 'keyword' }] })
      expect([...after.fields].sort()).toEqual(['brand', 'tags', 'title'])
      expect(after.columns.map(column => `${column.name}:${column.type}`).sort()).toEqual(['brand:keyword', 'kind:keyword', 'price:float', 'tags:keyword'])
      expect(await find({ q: '', filter: 'brand = Acme' })).toEqual(['a', 'c'])
      expect(await find({ q: '', filter: 'tags = warm' })).toEqual(['a', 'b'])
      expect(await find({ q: 'globex' })).toEqual(['b'])
      // Nothing else about it is lost.
      expect(await described()).toMatchObject({ id: 'sku', stem: 'en', documents: 3 })
      expect(await find({ q: 'walks' })).toEqual(['a'])
      expect(await find({ vector: { field: 'embedding', values: [1, 0] }, limit: 1 })).toEqual(['a'])
      expect(await find({ api: 'typesense', q: 'wellington', typos: 0 })).toEqual(['a', 'b', 'c'])
      expect((await listCurations(own, 'boots')).map(rule => rule.id)).toEqual(['rain'])
    })

    it('drops fields, and changes nothing when one change is wrong', async () => {
      const columns = [{ name: 'price', type: 'float' as const }, { name: 'kind', type: 'keyword' as const }]
      expect((await changeSchema(own, 'boots', { fields: ['title'], columns })).fields).toEqual(['title'])
      expect(await status(searchCollection(own, 'boots', { q: '', filter: 'brand = Acme' }))).toBe(422)
      const before = await described()
      const wrong: Parameters<typeof changeSchema>[2][] = [
        { fields: [], columns },
        { fields: ['title', 'a b'], columns },
        { fields: ['title', 'embedding'], columns },
        { fields: ['title', 'size'], columns: [...columns, { name: 'size', type: 'int' }] },
        { fields: ['title'], columns: [...columns, { name: 'size', type: 'nope' as 'int' }] },
        { fields: ['title'], columns: [...columns, { name: 'price', type: 'int' }] },
      ]
      for (const change of wrong)
        expect(await status(changeSchema(own, 'boots', change)), JSON.stringify(change)).toBe(422)
      expect(await status(changeSchema(own, 'missing', { fields: ['title'], columns }))).toBe(404)
      expect(await described()).toEqual(before!)
    })

    it('copies its schema, rules and documents into another project', async () => {
      const other = await Project.create({ name: 'Copies', slug: 'copies', team_id: teamId })
      await provisionProjectNamespace(other, 'growth')
      expect(await startCopy(own, 'boots', other, 'boots-2')).toEqual({ name: 'boots-2', documents: 3 })
      expect(await copyDocuments(own, 'boots', other, 'boots-2')).toEqual({ copied: 3, refused: 0 })
      // A job that is tried again changes nothing.
      expect(await copyDocuments(own, 'boots', other, 'boots-2')).toEqual({ copied: 3, refused: 0 })
      const [copy] = await listCollections(other)
      const { name: _, ...original } = (await described())!
      expect(copy).toMatchObject({ name: 'boots-2', id: 'sku', stem: 'en', fields: original.fields, columns: original.columns, documents: 3 })
      expect(copy!.vectors).toMatchObject([{ name: 'embedding', dims: 2 }])
      expect((await listSynonyms(other, 'boots-2')).map(rule => rule.id)).toEqual(['wellies'])
      expect((await listCurations(other, 'boots-2')).map(rule => rule.id)).toEqual(['rain'])
      expect(await status(startCopy(own, 'boots', other, 'boots-2'))).toBe(409)
      expect(await status(startCopy(own, 'missing', other, 'boots-3'))).toBe(404)
    })

    it('follows an alias to whichever collection it names', async () => {
      await createCollection(own, { name: 'boots-v2', fields: ['title'] })
      await upsertDocuments(own, 'boots-v2', [{ id: 'z', title: 'New boot' }])
      await putAlias(own, 'live', 'boots')
      expect(await find({ q: 'boot' }, 'live')).toEqual(['a', 'b', 'c'])
      // A rule written through the alias is the collection's own.
      await upsertSynonym(own, 'live', { id: 'through-alias', synonyms: ['rain', 'storm'] })
      expect((await listSynonyms(own, 'boots')).map(rule => rule.id).sort()).toEqual(['through-alias', 'wellies'])
      await deleteSynonym(own, 'live', 'through-alias')
      await putAlias(own, 'live', 'boots-v2')
      expect(await find({ q: 'boot' }, 'live')).toEqual(['z'])
      expect(await listAliases(own)).toEqual([{ alias: 'live', collection: 'boots-v2' }])

      expect(await status(putAlias(own, 'live', 'missing'))).toBe(404)
      expect(await status(putAlias(own, 'again', 'live'))).toBe(404)
      expect(await status(putAlias(own, 'boots', 'boots-v2'))).toBe(409)
      expect(await status(putAlias(own, 'a.b', 'boots'))).toBe(422)
      expect(await status(createCollection(own, { name: 'live', fields: ['title'] }))).toBe(409)
      expect(await status(deleteCollection(own, 'live'))).toBe(404)
      await deleteCollection(own, 'boots-v2')
      expect(await listAliases(own)).toEqual([])
      await putAlias(own, 'live', 'boots')
      await deleteAlias(own, 'live')
      expect(await status(deleteAlias(own, 'live'))).toBe(404)
    })

    it('deletes the documents a filter matches', async () => {
      expect(await status(deleteDocumentsWhere(own, 'boots', ' '))).toBe(422)
      expect([400, 422]).toContain(await status(deleteDocumentsWhere(own, 'boots', 'nope:=1')))
      expect(await status(deleteDocumentsWhere(own, 'missing', 'price:>1'))).toBe(404)
      expect(await deleteDocumentsWhere(own, 'boots', 'kind:=town && price:>25')).toEqual({ deleted: 1 })
      expect(await deleteDocumentsWhere(own, 'boots', 'price:>1000')).toEqual({ deleted: 0 })
      expect(await find({ q: '' })).toEqual(['a', 'b'])
    })
  })

  it('takes many rules at once, or none of them', async () => {
    for (const { id } of await listSynonyms(project, 'plain'))
      await deleteSynonym(project, 'plain', id)
    await upsertSynonym(project, 'plain', { id: 'kept', synonyms: ['a', 'b'] })
    await upsertSynonym(project, 'plain', { id: 'changed', synonyms: ['a', 'b'] })
    const good = { synonyms: [{ id: 'changed', synonyms: ['c', 'd'] }, { id: 'new', root: 'x', synonyms: ['y'] }], curations: [{ id: 'pin', rule: { query: 'boot', match: 'exact' as const }, includes: [{ id: '1', position: 1 }] }] }
    expect(await status(importRules(project, 'plain', { ...good, curations: [{ id: 'bad', rule: { query: '', match: 'exact' } }] }))).toBe(422)
    expect((await listSynonyms(project, 'plain')).map(rule => rule.id).sort()).toEqual(['changed', 'kept'])
    expect(await importRules(project, 'plain', good)).toEqual({ synonyms: 2, curations: 1 })
    expect((await listSynonyms(project, 'plain')).sort((a, b) => a.id < b.id ? -1 : 1)).toEqual([{ id: 'changed', synonyms: ['c', 'd'] }, { id: 'kept', synonyms: ['a', 'b'] }, { id: 'new', root: 'x', synonyms: ['y'] }])
    expect((await plain({ api: 'typesense', q: 'boot' }))[0]).toBe('1')
    expect(await status(importRules(project, 'missing', { synonyms: [], curations: [] }))).toBe(404)
    for (const id of ['changed', 'kept', 'new'])
      await deleteSynonym(project, 'plain', id)
    await deleteCuration(project, 'plain', 'pin')
  })

  it('keeps presets and stopwords for the whole project', async () => {
    await putPreset(project, 'listing', { query_by: 'title', per_page: 5 })
    expect(await listPresets(project)).toEqual([{ name: 'listing', value: { query_by: 'title', per_page: 5 } }])
    expect(await status(putPreset(project, 'a.b', { q: 'x' }))).toBe(422)
    for (const value of [{}, 'x', [], { filter_by: { a: 1 } }])
      expect(await status(putPreset(project, 'bad', value))).toBe(422)
    await deletePreset(project, 'listing')
    expect(await status(deletePreset(project, 'listing'))).toBe(404)

    await putStopwords(project, 'english', ['the', ' a ', 'the'], 'en')
    expect(await listStopwords(project)).toEqual([{ id: 'english', locale: 'en', stopwords: ['the', 'a'] }])
    expect(await status(putStopwords(project, 'empty', [' ']))).toBe(422)
    expect(await status(putStopwords(project, 'english', ['the'], 'English'))).toBe(422)
    await deleteStopwords(project, 'english')
    expect(await status(deleteStopwords(project, 'english'))).toBe(404)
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
