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
import { facetRows, toggleFacet } from '../../resources/components/elements/widget'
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
      }
    }
    finally {
      await node.stop()
    }
  }, 40_000)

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
