import { beforeAll, describe, expect, it } from 'bun:test'
import { actingAs } from '@stacksjs/testing'
import { refreshDatabase } from '@stacksjs/testing/database'
import { configurePoolRuntime, resetMemoryPool } from '../../app/Support/zigSearchPool'
import { owner } from '../fixtures/accounts'

/** Changing, copying and naming collections through the dashboard's API. What the engine does is engine-contract.test.ts. */
let as: ReturnType<typeof actingAs>
let base: string
let second: string

const read = async (path: string) => (await (await as.get(path)).json<{ data: any }>()).data

beforeAll(async () => {
  resetMemoryPool()
  configurePoolRuntime(null)
  await refreshDatabase()
  as = actingAs((await owner('Changer')).user)
  const make = async (name: string) => `/api/projects/${(await (await as.post('/api/projects', { name })).json<any>()).data.uuid}`
  base = await make('First')
  second = await make('Second')
  await as.post(`${base}/collections`, { name: 'shoes', fields: ['title'], columns: [{ name: 'price', type: 'int' }] })
  await as.post(`${base}/collections/shoes/documents`, { documents: [{ id: '1', title: 'Boot', price: 5, brand: 'Acme' }, { id: '2', title: 'Sneaker', price: 50, brand: 'Globex' }] })
}, 60_000)

describe('changing a collection', () => {
  it('takes the whole schema, and refuses half of it', async () => {
    expect((await as.patch(`${base}/collections/shoes`, { fields: ['title', 'brand'] })).status).toBe(422)
    const res = await as.patch(`${base}/collections/shoes`, { fields: ['title', 'brand'], columns: [{ name: 'price', type: 'int' }, { name: 'brand', type: 'keyword' }] })
    expect(res.status).toBe(200)
    expect((await res.json<any>()).data).toEqual({ name: 'shoes', fields: ['title', 'brand'], columns: [{ name: 'price', type: 'int' }, { name: 'brand', type: 'keyword' }] })
  })

  it('copies it with its documents, to another project of the team only', async () => {
    await as.post(`${base}/collections/shoes/rules`, { synonyms: [{ id: 'a', synonyms: ['boot', 'wellington'] }] })
    const res = await as.post(`${base}/collections/shoes/copy`, { name: 'shoes-2', to_project: second.split('/').pop() })
    expect(res.status).toBe(202)
    expect((await res.json<any>()).data).toMatchObject({ name: 'shoes-2', documents: 2 })
    expect(await read(`${second}/collections`)).toMatchObject([{ name: 'shoes-2', documents: 2, fields: ['title', 'brand'] }])
    expect(await read(`${second}/collections/shoes-2/synonyms`)).toHaveLength(1)

    const stranger = actingAs((await owner('Stranger')).user)
    const theirs = (await (await stranger.post('/api/projects', { name: 'Theirs' })).json<any>()).data.uuid
    expect((await as.post(`${base}/collections/shoes/copy`, { name: 'stolen', to_project: theirs })).status).toBe(404)
    expect((await as.post(`${base}/collections/shoes/copy`, { name: 'a.b' })).status).toBe(422)
    expect((await as.post(`${base}/collections/shoes/copy`, { name: 'SHOES' })).status).toBe(409)
  })

  it('moves an alias, and names each change in the audit log without what the filter held', async () => {
    await as.post(`${base}/collections/shoes/copy`, { name: 'shoes-next' })
    expect((await as.put(`${base}/aliases/live`, { collection: 'shoes' })).status).toBe(200)
    expect((await as.put(`${base}/aliases/live`, { collection: 'shoes-next' })).status).toBe(200)
    expect((await as.put(`${base}/aliases/live`, {})).status).toBe(422)
    expect(await read(`${base}/aliases`)).toEqual([{ alias: 'live', collection: 'shoes-next' }])
    expect((await as.put(`${base}/presets/listing`, { value: { query_by: 'title' } })).status).toBe(200)
    expect(await read(`${base}/presets`)).toEqual([{ name: 'listing', value: { query_by: 'title' } }])
    expect((await as.put(`${base}/stopwords/common`, { stopwords: ['the'] })).status).toBe(200)
    expect(await read(`${base}/stopwords`)).toEqual([{ id: 'common', stopwords: ['the'] }])

    const res = await as.delete(`${base}/collections/shoes/documents`, { filter: 'brand:=Globex' })
    expect(await res.json<any>()).toEqual({ data: { deleted: 1 } })
    const log = await (await as.get('/api/audit-log?limit=100')).text()
    for (const type of ['collection.changed', 'collection.copied', 'alias.saved', 'preset.saved', 'stopwords.saved', 'documents.deleted', 'rules.imported'])
      expect(log, type).toContain(type)
    expect(log).not.toContain('Globex')
  })
})
