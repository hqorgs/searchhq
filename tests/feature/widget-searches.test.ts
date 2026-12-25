import type { Person } from '../fixtures/accounts'
import { beforeAll, beforeEach, describe, expect, it } from 'bun:test'
import { db } from '@stacksjs/database'
import { resetRateLimiters } from '@stacksjs/router'
import { actingAs, featureTest } from '@stacksjs/testing'
import { refreshDatabase } from '@stacksjs/testing/database'
import { MOST_ROWS_A_DAY, recordWidgetSearch } from '../../app/Support/widgetSearches'
import { chooseResult, search } from '../../resources/components/elements/widget'
import { owner } from '../fixtures/accounts'

/** Searches that visitors of a customer's site make in the hosted widget. */
describe('widget searches', () => {
  let alice: Person
  let project: string
  let projectId: number
  let key: string
  const make = async (body: Record<string, unknown>) => (await (await actingAs(alice).post(`/api/projects/${project}/keys`, body)).json<{ data: { id: string, key: string } }>()).data
  const send = (body: unknown, headers: Record<string, string> = {}) => featureTest().withHeaders({ 'Content-Type': 'text/plain', 'Origin': 'https://shop.example', ...headers }).post('/api/widget-searches', typeof body === 'string' ? body : JSON.stringify(body))
  const stats = async (query = '') => (await (await actingAs(alice).get(`/api/projects/${project}/analytics${query}`)).json<{ data: { widget: any } }>()).data.widget
  const rows = () => db.selectFrom('widget_searches').selectAll().execute()

  beforeAll(async () => {
    await refreshDatabase()
    alice = (await owner('Alice')).user
    project = (await (await actingAs(alice).post('/api/projects', { name: 'Shop' })).json<{ data: { uuid: string } }>()).data.uuid
    projectId = Number((await db.selectFrom('projects').select(['id']).where('uuid', '=', project).executeTakeFirst())!.id)
    key = (await make({ name: 'Site', type: 'search' })).key
  }, 60_000)
  beforeEach(async () => {
    resetRateLimiters()
    await db.deleteFrom('widget_searches').execute()
  })

  it('counts searches, misses and opened results, and shows them to the team', async () => {
    const res = await send({ key, collection: 'shoes', query: ' Red  Shoes ', found: 12 })
    expect(res.status).toBe(204)
    await send({ key, collection: 'shoes', query: 'red shoes', found: 10, opened: { id: 'sku-1', title: 'Red shoe' } })
    await send({ key, collection: 'shoes', query: 'red shoes', opened: { id: 'sku-1', title: 'Red shoe' } })
    await send({ key, collection: 'hats', query: 'fedroa', found: 0 })
    expect(await stats()).toEqual({
      searches: 3,
      opened: 2,
      withoutResults: 1,
      topQueries: [{ query: 'red shoes', count: 2, opened: 2, avgHits: 10 }, { query: 'fedroa', count: 1, opened: 0, avgHits: 0 }],
      noResultQueries: [{ query: 'fedroa', collection: 'hats', count: 1 }],
      topResults: [{ document: 'sku-1', title: 'Red shoe', collection: 'shoes', opened: 2 }],
    })
    expect(await stats('?collection=hats')).toMatchObject({ searches: 1, opened: 0, topResults: [] })
  })

  it('refuses what is not a report, a key that does not fit, and an origin the key is not for', async () => {
    const good = { key, collection: 'shoes', query: 'red', found: 1 }
    for (const bad of ['', 'nonsense', '[]', 'null', { ...good, query: ' ' }, { ...good, collection: 'a b' }, { ...good, found: -1 }, { ...good, found: undefined }, { ...good, found: 'many' }, { ...good, key: undefined }])
      expect([bad, (await send(bad)).status]).toEqual([bad, 422])
    expect((await send({ ...good, query: 'x'.repeat(5000) })).status).toBe(413)
    expect((await send({ ...good, key: 'searchhq_pk_wrong' })).status).toBe(401)
    const only = await make({ name: 'Hats', type: 'search', collections: ['hats*'] })
    expect((await send({ ...good, key: only.key })).status).toBe(403)
    expect((await send({ ...good, key: only.key, collection: 'hats-2' })).status).toBe(204)
    const writes = await make({ name: 'Import', type: 'scoped', actions: ['documents:write'] })
    expect((await send({ ...good, key: writes.key })).status).toBe(403)
    await actingAs(alice).post(`/api/projects/${project}/keys/${only.id}/revoke`, {})
    expect((await send({ ...good, key: only.key, collection: 'hats-2' })).status).toBe(401)
    expect(await rows()).toHaveLength(1)
  })

  it('keeps no email address, one line of text, and only so much a day', async () => {
    await send({ key, collection: 'shoes', query: 'order of ann@example.test', found: 0 })
    expect(await rows()).toHaveLength(0)
    await send({ key, collection: 'shoes', query: `a\u0000b\n${'\u{1F45F}'.repeat(300)}\uD83D`, found: 1 })
    const [row] = await rows() as any[]
    expect([...row.term]).toHaveLength(200)
    expect(row.term).toStartWith('a b \u{1F45F}')

    const day = new Date().toISOString().slice(0, 10)
    const fill = Array.from({ length: MOST_ROWS_A_DAY - 1 }, (_, n) => ({ project_id: projectId, team_id: null, day, collection: 'shoes', term: `t${n}`, times: 1 }))
    for (let at = 0; at < fill.length; at += 100)
      await db.insertInto('widget_searches').values(fill.slice(at, at + 100) as never).execute()
    await recordWidgetSearch({ key, collection: 'shoes', query: 'one more', found: 1 }, 'https://shop.example')
    expect(await rows()).toHaveLength(MOST_ROWS_A_DAY)
    await recordWidgetSearch({ key, collection: 'shoes', query: 't0', found: 1 }, 'https://shop.example')
    expect((await rows() as any[]).find(entry => entry.term === 't0').times).toBe(2)
  })

  it('is told by the widget once results were read or opened, and only where the page asks for it', async () => {
    const engine = Bun.serve({ port: 0, fetch: () => Response.json({ found: 7, took_ms: 1, hits: [{ document: { id: 'sku-1', title: 'Red shoe' } }] }) })
    const told: any[] = []
    const real = globalThis.fetch
    globalThis.fetch = ((url: any, init: any) => {
      if (!String(url).startsWith('https://searchhq.org/'))
        return real(url, init)
      told.push({ url, type: init.headers['Content-Type'], credentials: init.credentials, ...JSON.parse(init.body) })
      return Promise.resolve(new Response(null, { status: 204 }))
    }) as typeof fetch
    const widgetWith = (more: Record<string, unknown>) => ({ endpoint: engine.url.origin, collection: 'shoes', protocol: 'native', apiKey: key, analytics: true, items: '', chosen: [], facets: '', query: '', results: [], dispatchEvent: () => true, ...more }) as any
    const type = async (widget: any, text: string) => {
      search(widget, text, { idleItems: 0 })
      for (let tries = 0; widget.pending && tries < 100; tries++)
        await Bun.sleep(20)
    }
    const click = { preventDefault: () => {} } as Event
    const g = globalThis as any
    const hadMouseEvent = 'MouseEvent' in g
    g.MouseEvent ??= class {}
    try {
      const silent = [widgetWith({ analytics: false }), widgetWith({ apiKey: 'signed-scoped-key' }), widgetWith({ apiKey: '' })]
      for (const widget of silent) {
        await type(widget, 'red')
        chooseResult(widget, 0, click)
      }
      expect(told).toEqual([])

      const widget = widgetWith({})
      await type(widget, 're')
      await type(widget, 'red')
      chooseResult(widget, 0, click)
      chooseResult(widget, 0, click)
      const opened = { id: 'sku-1', title: 'Red shoe' }
      const always = { url: 'https://searchhq.org/api/widget-searches', type: 'text/plain', credentials: 'omit', key, collection: 'shoes', query: 'red' }
      expect(told).toEqual([{ ...always, found: 7, opened }, { ...always, opened }])

      // Read without opening anything; a space and a narrower choice are the same search.
      told.length = 0
      const reader = widgetWith({})
      search(reader, 'red', { idleItems: 0 })
      await type(reader, 'red ')
      await type(reader, 'red')
      expect(told).toEqual([])
      await Bun.sleep(2200)
      await type(reader, 'red')
      await Bun.sleep(2200)
      expect(told).toEqual([{ ...always, found: 7 }])
    }
    finally {
      globalThis.fetch = real
      if (!hadMouseEvent)
        delete g.MouseEvent
      engine.stop(true)
    }
  }, 20_000)
})
