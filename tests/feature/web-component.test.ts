import { describe, expect, it } from 'bun:test'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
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
})
