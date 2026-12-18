import { describe, expect, it } from 'bun:test'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import HealthAction from '../../app/Actions/HealthAction'
import HostedElementsAction, { resolveHostedElementFile } from '../../app/Actions/HostedElementsAction'
import OpenApiAction from '../../app/Actions/OpenApiAction'
import {
  filterLocalItems,
  highlightText,
  isSafeUrl,
  parseItems,
  resolveProtocol,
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
  })

  it('safely highlights matched query tokens while escaping HTML', () => {
    expect(highlightText('Multi-Writer Raft Quorum', 'raft')).toBe(
      'Multi-Writer <mark class="shq-mark">Raft</mark> Quorum',
    )
    expect(highlightText('<script>alert("raft")</script>', 'raft')).toBe(
      '&lt;script&gt;alert(&quot;<mark class="shq-mark">raft</mark>&quot;)&lt;/script&gt;',
    )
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

  it('serves the public /status page with operational platform services and hosted revision info', async () => {
    const statusView = resolve(ROOT, 'resources/views/status/index.stx')
    expect(existsSync(statusView)).toBe(true)
    const content = readFileSync(statusView, 'utf8')
    expect(content).toContain('All systems operational')
    expect(content).toContain('Run live probe')
    expect(content).toContain('/elements/manifest.json')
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

  it('serves /api/health and /api/openapi.json with CORS headers and valid payloads', async () => {
    const healthRes = await HealthAction.handle({} as any)
    expect(healthRes.status).toBe(200)
    expect(healthRes.headers.get('access-control-allow-origin')).toBe('*')
    const health = await healthRes.json()
    expect(health.ok).toBe(true)
    expect(health.capabilities.protocols).toContain('native-v1')
    expect(health.capabilities.stemming_languages).toContain('en')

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
