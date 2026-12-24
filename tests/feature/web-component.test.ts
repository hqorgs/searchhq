import { describe, expect, it } from 'bun:test'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import HostedElementsAction, { resolveHostedElementFile } from '../../app/Actions/HostedElementsAction'
import OpenApiAction from '../../app/Actions/OpenApiAction'
import {
  filterLocalItems,
  highlightText,
  isSafeUrl,
  parseItems,
  queryEndpoint,
  resolveProtocol,
  searchUrl,
} from '../../resources/components/elements/search-client'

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
      expect(searchUrl(`https://pool.example${full}`, resolveProtocol(full), 'other')).toBe(`https://pool.example${full}`)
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

  it('serves /api/openapi.json with CORS headers and a valid payload', async () => {
    const specRes = await OpenApiAction.handle({} as any)
    expect(specRes.status).toBe(200)
    expect(specRes.headers.get('access-control-allow-origin')).toBe('*')
    const spec = await specRes.json()
    expect(spec.openapi).toBe('3.1.0')
    expect(spec.paths['/v1/collections/{collection}/search']).toBeDefined()
    expect(spec.paths['/v1/raft/status']).toBeDefined()
    expect(spec.paths['/api/health']).toBeDefined()
  })
})
