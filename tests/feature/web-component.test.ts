import { describe, expect, it } from 'bun:test'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { docPages } from '../../resources/data/docs'
import HostedElementsAction, { resolveHostedElementFile } from '../../app/Actions/HostedElementsAction'
import {
  filterLocalItems,
  filtersFor,
  highlightText,
  isSafeUrl,
  parseItems,
  queryEndpoint,
  resolveProtocol,
  searchUrl,
} from '../../resources/components/elements/search-client'
import { facetRows, isSettled, LABELS, labelOf, moreHref, resultRows, search, toggleFacet } from '../../resources/components/elements/widget'
import { withFacet } from '../../resources/components/ProjectPage'
import { ENGINE_BIN, startEngine } from '../fixtures/engine'
import { importSample } from '../fixtures/samples'

const ROOT = resolve(import.meta.dir, '../..')

describe('SearchHQ Web Components (@searchhq/elements)', () => {
  it('filters and ranks local quick-jump items with exact and prefix priority', () => {
    const items = parseItems(JSON.stringify([
      { id: '1', title: 'Benchmarks', category: 'Pages', href: '/benchmarks', keywords: 'latency' },
      { id: '2', title: 'Raft consensus', category: 'Features', href: '/features/replicas-and-failover', keywords: 'ha quorum' },
      { id: '3', title: 'Pricing', category: 'Pages', href: '/pricing', keywords: 'byoc aws hetzner' },
    ]))
    expect(items).toHaveLength(3)
    expect(filterLocalItems(items, 'quorum')[0]?.id).toBe('2')
    expect(filterLocalItems(items, 'pric')[0]?.id).toBe('3')
    expect(filterLocalItems(items, 'nonexistent')).toEqual([])
  })

  it('auto-detects native, typesense, meilisearch and demo protocols', () => {
    expect(resolveProtocol('/api/demo/search', 'auto')).toBe('demo')
    expect(resolveProtocol('https://pool.searchhq.org', 'auto')).toBe('native')
    expect(resolveProtocol('https://pool.searchhq.org', 'typesense')).toBe('typesense')
    expect(resolveProtocol('https://pool.searchhq.org', 'meilisearch')).toBe('meilisearch')
  })

  it('validates safe navigation URLs and rejects javascript/data URIs', () => {
    expect(isSafeUrl('/features/web-component')).toBe(true)
    expect(isSafeUrl('https://searchhq.org/docs')).toBe(true)
    expect(isSafeUrl('#calculator')).toBe(true)
    expect(isSafeUrl('javascript:alert(1)')).toBe(false)
    expect(isSafeUrl('//evil.example/phish')).toBe(false)
    expect(isSafeUrl('data:text/html,<script>alert(1)</script>')).toBe(false)
    for (const relative of ['docs/intro', './intro', '../pricing', '?page=2'])
      expect(isSafeUrl(relative), relative).toBe(true)
    for (const elsewhere of ['/\\\\evil.example', '/\\evil.example', '\\\\evil.example', ' //evil.example', 'mailto:a@b.example', ''])
      expect(isSafeUrl(elsewhere), elsewhere).toBe(false)
  })

  it('writes a number bare, which number and text columns both take, and only a plain one', () => {
    const one = (value: string) => filtersFor('native', '', [{ field: 'x', value }])[0]
    expect(['2021', '-1.5', '007', '1.50', 'red', '12 "x"'].map(one)).toEqual(['x = 2021', 'x = -1.5', 'x = "007"', 'x = "1.50"', 'x = "red"', 'x = "12 \\"x\\""'])
    expect(withFacet('', 'native', 'year', '2021')).toBe('year = 2021')
  })

  it('has every attribute in the docs and the README', () => {
    const readme = readFileSync(resolve(ROOT, 'resources/components/elements/README.md'), 'utf8')
    const table = docPages.find(page => page.slug === 'web-component')!.sections.find(section => section.heading === 'Every attribute')!
    const listed = table.table!.rows.map(([name]) => name!.replaceAll('`', ''))
    const taken = ['search-box', 'search-palette'].flatMap((name) => {
      const source = readFileSync(resolve(ROOT, `resources/components/elements/${name}.stx`), 'utf8')
      const { properties } = JSON.parse(/<script component[^>]*>([\s\S]*?)<\/script>/.exec(source)![1]!) as { properties: Record<string, { attribute?: boolean | string }> }
      return Object.entries(properties).filter(([, property]) => property.attribute !== false).map(([key]) => key.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`))
    })
    // `stem` is for our own demo alone: a collection has it set.
    expect([...new Set(taken)].filter(name => name !== 'stem').sort()).toEqual([...listed].sort())
    expect(listed.filter(name => !readme.includes(`| \`${name}\` |`))).toEqual([])
    for (const key of Object.keys(LABELS))
      expect(table.body).toContain(`\`${key}\``)
  })

  it('speaks the language of the page', () => {
    const german = { labels: '{"noResults":"Nichts zu %s","results":5}' } as never
    expect(labelOf(german, 'noResults', 'rot $&')).toBe('Nichts zu rot $&')
    expect(labelOf(german, 'results', '3')).toBe('3 results')
    expect(labelOf({ labels: '' } as never, 'seeAll')).toBe('See all results')
  })

  it('searches a host through its protocol, and a full search address as it is', () => {
    expect(searchUrl('https://pool.example/', 'native', 'my docs')).toBe('https://pool.example/v1/collections/my%20docs/search')
    expect(searchUrl('https://pool.example', 'typesense', 'docs')).toBe('https://pool.example/collections/docs/documents/search')
    for (const full of ['/v1/collections/docs/search', '/collections/docs/documents/search', '/indexes/docs/search'])
      expect(searchUrl(`https://pool.example${full}`, resolveProtocol(full) as 'native', 'other')).toBe(`https://pool.example${full}`)
  })

  it('treats a failure and an answer without results as errors, never as nothing found', async () => {
    let answer = () => new Response('<h1>Bad gateway</h1>')
    const server = Bun.serve({ port: 0, fetch: () => answer() })
    const ask = () => queryEndpoint({ endpoint: `http://localhost:${server.port}`, collection: 'docs', query: 'raft' })
    try {
      await expect(ask()).rejects.toThrow('did not answer with search results')
      answer = () => Response.json({ ok: true })
      await expect(ask()).rejects.toThrow('did not answer with search results')
      answer = () => Response.json({ error: { message: 'unauthorized' } }, { status: 401 })
      await expect(ask()).rejects.toThrow('unauthorized')
      answer = () => Response.json({ found: 0, hits: [] })
      expect(await ask()).toMatchObject({ found: 0, hits: [] })
    }
    finally {
      server.stop(true)
    }
  })

  it('keeps the page\'s own filter whole when a visitor narrows the results', () => {
    const chosen = [{ field: 'kind', value: 'a "b" \\ c' }]
    expect(filtersFor('native', ' price < 4 OR sale = true ', chosen)).toEqual(['price < 4 OR sale = true', 'kind = "a \\"b\\" \\\\ c"'])
    expect(filtersFor('typesense', '', [{ field: 'kind', value: 'foot wear' }])).toEqual(['kind:=`foot wear`'])
    expect(filtersFor('native')).toEqual([])
    // Any value of one field will do; different fields must all match.
    const several = [{ field: 'kind', value: 'a' }, { field: 'brand', value: 'x' }, { field: 'kind', value: 'b' }]
    expect(filtersFor('native', '', several)).toEqual(['kind = "a" OR kind = "b"', 'brand = "x"'])
    expect(filtersFor('typesense', '', several)).toEqual(['kind:=`a` || kind:=`b`', 'brand:=`x`'])
  })

  it('lists a chosen value even when nothing matches it any more, and takes it back', () => {
    const chip = { closest: () => chip, getAttribute: (name: string) => name === 'data-facet' ? 'main_kind' : 'boots' }
    const widget = { facetCounts: [{ field: 'main_kind', values: [{ value: 'hats', count: 2 }] }], chosen: [] } as any
    expect(facetRows(widget)[0]).toMatchObject({ label: 'main kind', chips: [{ value: 'hats', count: 2, on: false }] })
    expect(toggleFacet(widget, { target: chip } as any)).toBe(true)
    expect(facetRows(widget)[0]!.chips.map(({ value, count, on }) => [value, count, on])).toEqual([['boots', 0, true], ['hats', 2, false]])
    toggleFacet(widget, { target: chip } as any)
    expect(widget.chosen).toEqual([])
    expect(toggleFacet(widget, { target: null } as any)).toBe(false)
  })

  it.skipIf(!ENGINE_BIN)('filters and counts through every protocol of a real engine', async () => {
    const odd = 'it\'s "odd" \\ & more'
    const node = await startEngine()
    try {
      const send = async (method: string, path: string, body: string) => {
        const res = await fetch(`${node.url}${path}`, { method, headers: { 'Authorization': `Bearer ${node.adminKey}`, 'Content-Type': 'application/json' }, body })
        expect(res.ok, await res.text()).toBe(true)
      }
      await send('PUT', '/v1/collections/shop', JSON.stringify({ fields: ['title'], columns: [{ name: 'kind', type: 'keyword' }, { name: 'price', type: 'float' }] }))
      await send('POST', '/v1/collections/shop/documents', [
        { id: '1', title: 'red shoe', kind: 'foot wear', price: 3 },
        { id: '2', title: 'red boot', kind: 'foot wear', price: 9 },
        { id: '3', title: 'red hat', kind: odd, price: 3 },
        { id: '4', title: 'red coat', kind: 'coats', price: 90 },
      ].map(doc => JSON.stringify(doc)).join('\n'))

      const cheap = { native: 'price < 5 OR price = 9', typesense: 'price:<5 || price:=9', meilisearch: 'price < 5 OR price = 9' }
      for (const [protocol, filter] of Object.entries(cheap)) {
        const ask = (value?: string) => queryEndpoint({ endpoint: node.url, apiKey: node.adminKey, collection: 'shop', protocol, query: 'red', queryBy: 'title', filter, facets: ['kind'], chosen: value ? [{ field: 'kind', value }] : [] })
        const all = await ask()
        expect(all.found, protocol).toBe(3)
        expect(all.facets, protocol).toEqual([{ field: 'kind', values: [{ value: 'foot wear', count: 2 }, { value: odd, count: 1 }] }])
        expect((await ask('foot wear')).hits.map(hit => hit.id).sort(), protocol).toEqual(['1', '2'])
        expect((await ask(odd)).hits.map(hit => hit.id), protocol).toEqual(['3'])
        expect((await ask('coats')).found, protocol).toBe(0)
        // Two values of one field widen the results, and every value keeps its count.
        const both = await queryEndpoint({ endpoint: node.url, apiKey: node.adminKey, collection: 'shop', protocol, query: 'red', queryBy: 'title', filter, facets: ['kind'], chosen: [{ field: 'kind', value: 'foot wear' }, { field: 'kind', value: odd }] })
        expect(both.found, protocol).toBe(3)
        expect((await ask('foot wear')).facets, protocol).toEqual(all.facets)
      }
    }
    finally {
      await node.stop()
    }
  }, 40_000)

  it.skipIf(!ENGINE_BIN)('marks what the engine matched, and follows `typos` and `limit`', async () => {
    const node = await startEngine()
    try {
      const send = async (path: string, body: unknown) => {
        const res = await fetch(`${node.url}${path}`, { method: 'POST', headers: { 'Authorization': `Bearer ${node.adminKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        expect(res.ok, await res.text()).toBe(true)
      }
      await send('/collections', { name: 'shoes', fields: [{ name: 'title', type: 'string', stem: true, locale: 'en' }, { name: 'subtitle', type: 'string' }] })
      const documents = Array.from({ length: 9 }, (_, at) => ({ id: String(at), title: `Running <shoes> ${at}`, subtitle: 'For the road' }))
      for (const document of documents)
        await send('/collections/shoes/documents', document)
      await send('/indexes/boots/documents', documents)
      const widget = (query: string, hits: unknown[]) => ({ query, results: hits, activeIdx: 0 }) as any
      for (const [protocol, collection] of [['typesense', 'shoes'], ['meilisearch', 'boots']]) {
        const query = 'runing shoez'
        const { hits } = await queryEndpoint({ endpoint: node.url, apiKey: node.adminKey, collection, protocol, query, limit: 8 })
        expect(hits, protocol).toHaveLength(8)
        const [row] = resultRows(widget(query, hits))
        expect(row!.titleHtml, protocol).toMatch(/^<mark class="shq-mark">Running<\/mark> &lt;<mark class="shq-mark">shoes<\/mark>&gt; \d$/)
        expect(row!.subtitleHtml, protocol).toBe('For the road')
      }
      const typed = (typos: number) => queryEndpoint({ endpoint: node.url, apiKey: node.adminKey, collection: 'shoes', protocol: 'typesense', query: 'shoez', typos })
      expect((await typed(0)).found).toBe(0)
      expect((await typed(1)).found).toBe(9)
    }
    finally {
      await node.stop()
    }
  }, 40_000)

  it.skipIf(!ENGINE_BIN)('searches a collection with any fields, and narrows it by a number', async () => {
    const node = await startEngine()
    try {
      const send = async (path: string, body: unknown) => {
        const res = await fetch(`${node.url}${path}`, { method: 'POST', headers: { 'Authorization': `Bearer ${node.adminKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        expect(res.ok, await res.text()).toBe(true)
      }
      await send('/collections', { name: 'films', fields: [{ name: 'title', type: 'string' }, { name: 'plot', type: 'string' }, { name: 'year', type: 'int32', facet: true }, { name: 'code', type: 'string', facet: true }] })
      for (const [id, year, code] of [['1', 2021, '007'], ['2', 2022, '42']])
        await send('/collections/films/documents', { id, title: 'Red', plot: 'crimson', year, code })
      const ask = (protocol: string, more = {}) => queryEndpoint({ endpoint: node.url, apiKey: node.adminKey, collection: 'films', protocol, query: 'red', facets: ['year', 'code'], ...more })
      for (const protocol of ['native', 'typesense', 'meilisearch']) {
        expect((await ask(protocol)).found, protocol).toBe(2)
        for (const [field, value, id] of [['year', '2021', '1'], ['code', '007', '1'], ['code', '42', '2']])
          expect((await ask(protocol, { chosen: [{ field, value }] })).hits.map(hit => hit.id), `${protocol} ${value}`).toEqual([id!])
      }
      expect((await ask('typesense', { query: 'crimson', subtitleField: 'plot' })).found).toBe(2)
    }
    finally {
      await node.stop()
    }
  }, 40_000)

  it('keeps the last results until the next ones are there, but lets none be chosen', async () => {
    const server = Bun.serve({ port: 0, fetch: () => Response.json({ found: 1, took_ms: 1, hits: [{ document: { id: 'new', title: 'New' } }] }) })
    const old = [{ id: 'old', title: 'Old' }]
    const widget = { endpoint: server.url.origin, collection: 'docs', protocol: 'native', items: '', chosen: [], facets: '', query: 'ol', results: old, totalFound: 1, dispatchEvent: () => true } as any
    try {
      search(widget, 'ne', { idleItems: 0 })
      expect([widget.results, widget.pending, isSettled(widget)]).toEqual([old, true, false])
      for (let tries = 0; widget.pending && tries < 100; tries++)
        await Bun.sleep(20)
      expect([widget.results[0].id, isSettled(widget)]).toEqual(['new', true])
      search(widget, '', { idleItems: 0 })
      expect(widget.results).toEqual([])
    }
    finally {
      server.stop(true)
    }
  })

  it('links to the page\'s own search page when there is more to see', () => {
    const widget = { query: ' red shoe ', results: [1, 2], totalFound: 9, pending: false, notice: '', resultsHref: '/search' } as any
    expect(moreHref(widget)).toBe('/search?q=red%20shoe')
    expect(moreHref({ ...widget, resultsHref: '/search?in=docs' })).toBe('/search?in=docs&q=red%20shoe')
    for (const change of [{ totalFound: 2 }, { query: '' }, { pending: true }, { resultsHref: '' }, { resultsHref: 'javascript:alert(1)' }])
      expect(moreHref({ ...widget, ...change })).toBe('')
  })

  it('tells the console why a search failed, and the visitor only that it did', async () => {
    const server = Bun.serve({ port: 0, fetch: () => Response.json({ error: { message: 'A key is needed.' } }, { status: 401 }) })
    const said: string[] = []
    const events: any[] = []
    const { error } = console
    console.error = (text: string) => said.push(text)
    const widget = { endpoint: server.url.origin, collection: 'docs', protocol: 'native', items: '', chosen: [], facets: '', results: [], dispatchEvent: (event: CustomEvent) => events.push(event.detail) } as any
    try {
      search(widget, 'raft', { idleItems: 0 })
      for (let tries = 0; widget.pending && tries < 100; tries++)
        await Bun.sleep(20)
    }
    finally {
      console.error = error
      server.stop(true)
    }
    expect(widget.notice).toBe('Search is not working right now. Try again in a moment.')
    expect(said).toHaveLength(1)
    expect(said[0]).toContain('(401): A key is needed.')
    expect(said[0]).toContain('Check `api-key`')
    expect(events).toEqual([{ message: 'A key is needed.', status: 401, query: 'raft' }])
  })

  it.skipIf(!ENGINE_BIN)('holds a visitor to the filter in a key signed the way the docs show', async () => {
    const sample = docPages.find(page => page.slug === 'web-component')!.sections.map(section => section.code ?? '').find(code => code.includes('scopedKey'))!
    const scopedKey = (await importSample(sample)).scopedKey!
    const node = await startEngine()
    const parent = 'test-search-only-key'
    try {
      const send = async (method: string, path: string, body: string) => {
        const res = await fetch(`${node.url}${path}`, { method, headers: { 'Authorization': `Bearer ${node.adminKey}`, 'Content-Type': 'application/json', 'X-Namespace': 'scoped' }, body })
        expect(res.ok, await res.text()).toBe(true)
      }
      await send('PUT', '/v1/namespaces/scoped', '{}')
      await send('POST', '/keys', JSON.stringify({ value: parent, actions: ['documents:search'], collections: ['*'] }))
      await send('PUT', '/v1/collections/orders', JSON.stringify({ fields: ['title'], columns: [{ name: 'customer_id', type: 'keyword' }] }))
      await send('POST', '/v1/collections/orders/documents', '{"id":"1","title":"red shoe","customer_id":"42"}\n{"id":"2","title":"red hat","customer_id":"43"}')
      const ask = (apiKey: string, protocol: string, filter?: string) => queryEndpoint({ endpoint: node.url, apiKey, collection: 'orders', protocol, query: 'red', queryBy: 'title', filter })
      const key = scopedKey(parent, 'customer_id:=42')
      expect((await ask(parent, 'typesense')).found).toBe(2)
      expect((await ask(key, 'typesense')).hits.map(hit => hit.id)).toEqual(['1'])
      expect((await ask(key, 'typesense', 'customer_id:=43')).found).toBe(0)
      for (const protocol of ['native', 'meilisearch'])
        await expect(ask(key, protocol)).rejects.toThrow('key is needed')
    }
    finally {
      await node.stop()
    }
  }, 40_000)

  it('safely highlights matched query tokens while escaping HTML', () => {
    expect(highlightText('Multi-Writer Raft Quorum', 'raft')).toBe(
      'Multi-Writer <mark class="shq-mark">Raft</mark> Quorum',
    )
    expect(highlightText('<script>alert("raft")</script>', 'raft')).toBe(
      '&lt;script&gt;alert(&quot;<mark class="shq-mark">raft</mark>&quot;)&lt;/script&gt;',
    )
    expect(highlightText('Tom & Jerry <b>', 'amp lt')).toBe('Tom &amp; Jerry &lt;b&gt;')
  })

  it('emits hosted entrypoint, SRI manifest and custom-elements.json via Stacks build', () => {
    const entryPath = resolve(ROOT, 'public/searchhq-elements.js')
    const manifestPath = resolve(ROOT, 'public/elements/manifest.json')
    expect(existsSync(entryPath)).toBe(true)
    expect(existsSync(manifestPath)).toBe(true)

    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
    expect(manifest.name).toBe('@searchhq/elements')
    expect(manifest.entrypoint).toBe('/searchhq-elements.js')
    expect(manifest.csp?.styleSrc?.length).toBeGreaterThanOrEqual(2)

    const bundleFile = manifest.files.find((f: { path: string }) => f.path.endsWith('/bundle.js'))
    expect(bundleFile?.integrity).toMatch(/^sha384-/)
    expect(bundleFile?.gzipBytes).toBeLessThan(25_000)

    const cemFile = manifest.files.find((f: { path: string }) => f.path.endsWith('/custom-elements.json'))
    expect(cemFile).toBeDefined()
    const cem = JSON.parse(readFileSync(resolve(ROOT, 'public', cemFile.path.replace(/^\/+/, '')), 'utf8'))
    const tags = cem.modules.flatMap((m: { declarations?: Array<{ tagName?: string }> }) =>
      (m.declarations || []).map(d => d.tagName).filter(Boolean),
    )
    expect(tags).toContain('searchhq-search')
    expect(tags).toContain('searchhq-search-box')
  })

  it('keeps every published bundle in the repository, so a pinned page survives the next release', () => {
    const { revision } = JSON.parse(readFileSync(resolve(ROOT, 'public/elements/manifest.json'), 'utf8'))
    const tracked = Bun.spawnSync(['git', 'ls-files', 'public/elements'], { cwd: ROOT }).stdout.toString()
    expect(tracked, `The widgets changed. Run: git add -f public/elements/${revision}`).toContain(`public/elements/${revision}/bundle.js`)
  })

  it('serves hosted Web Component CDN assets with CORS, CORP and immutable caching while blocking traversal', async () => {
    const entryRes = await HostedElementsAction.handle({ method: 'GET', url: 'https://searchhq.org/searchhq-elements.js' } as any)
    expect(entryRes.status).toBe(200)
    expect(entryRes.headers.get('access-control-allow-origin')).toBe('*')
    expect(entryRes.headers.get('cross-origin-resource-policy')).toBe('cross-origin')
    expect(entryRes.headers.get('cache-control')).toContain('max-age=300')

    const manifest = JSON.parse(readFileSync(resolve(ROOT, 'public/elements/manifest.json'), 'utf8'))
    const bundlePath = manifest.immutableEntrypoint as string
    const bundleRes = await HostedElementsAction.handle({ method: 'GET', url: `https://searchhq.org${bundlePath}` } as any)
    expect(bundleRes.status).toBe(200)
    expect(bundleRes.headers.get('access-control-allow-origin')).toBe('*')
    expect(bundleRes.headers.get('cache-control')).toContain('immutable')

    const preflight = await HostedElementsAction.handle({ method: 'OPTIONS', url: 'https://searchhq.org/searchhq-elements.js' } as any)
    expect(preflight.status).toBe(204)
    expect(preflight.headers.get('access-control-allow-origin')).toBe('*')

    expect(resolveHostedElementFile('/elements/../package.json')).toBeNull()
    expect(resolveHostedElementFile('/elements/0.1.0/../../.env')).toBeNull()
  })
})
