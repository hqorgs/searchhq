import { describe, expect, it } from 'bun:test'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { loadStxConfig, renderTemplate } from '@stacksjs/stx'
import { featureTest } from '@stacksjs/testing'
import { runBackupRestoreDrill } from '../../app/Support/backupDrill'
import { clearOpsAlerts, listRecentOpsAlerts, sendOpsAlert } from '../../app/Support/opsAlerts'
import desktopConfig from '../../config/desktop'
import mobileConfig from '../../config/mobile'
import searchhqConfig from '../../config/searchhq'
import { benchmarkRun, mapshqRun } from '../../resources/data/benchmarks'
import { docPages } from '../../resources/data/docs'

async function renderView(view: string, params: Record<string, string> = {}) {
  const context: Record<string, unknown> = { params }
  const html = await renderTemplate(resolve('resources/views', view), { options: await loadStxConfig(), context })
  return { status: Number(context.__stxResponseStatus ?? 200), html }
}

describe('S6 benchmarks, instant-search demo & docs', () => {
  it('renders /benchmarks with reproducible command and verified numbers', async () => {
    const { status, html } = await renderView('benchmarks.stx')
    expect(status).toBe(200)
    expect(html).toContain(benchmarkRun.command)
    expect(html).toContain('One-letter last word')
    expect(html).toContain('Vector ANN benchmark')
  })

  it('renders the MapsHQ release run beside the gates it is measured against', async () => {
    const { status, html } = await renderView('benchmarks.stx')
    expect(status).toBe(200)
    expect(html).toContain(`data-dataset="${mapshqRun.dataset.name}"`)
    expect(html).toContain(`${mapshqRun.dataset.documents.toLocaleString()} real streets`)
    expect(html).toContain('Typesense 30.2')
    expect(html).toContain(`zig-search measured (${mapshqRun.release})`)
    expect(html).toContain(`${mapshqRun.engines[0].importDocsPerSec.toLocaleString()} docs/s`)
    expect(mapshqRun.engines.map(e => e.engine)).toEqual(['zig-search', 'zig-search (Typesense API)', 'Typesense'])
  })

  it('renders /demo and answers live prefix, typo and faceted queries via /api/demo/search', async () => {
    const { status, html } = await renderView('demo.stx')
    expect(status).toBe(200)
    expect(html).toContain('Instant-search demo')

    const prefix = await (await featureTest().get('/api/demo/search?q=hopeman%20c')).json<any>()
    expect(prefix.data.found).toBeGreaterThanOrEqual(1)
    expect(prefix.data.hits[0].document.title).toContain('Hopeman')

    const typo = await (await featureTest().get('/api/demo/search?q=typesnse')).json<any>()
    expect(typo.data.found).toBeGreaterThanOrEqual(1)
    expect(typo.data.hits[0].document.title).toContain('Typesense')

    const faceted = await (await featureTest().get('/api/demo/search?category=engine')).json<any>()
    expect(faceted.data.hits.every((h: any) => h.document.category === 'engine')).toBe(true)

    const stemmedOn = await (await featureTest().get('/api/demo/search?q=connections&stem=en')).json<any>()
    expect(stemmedOn.data.found).toBeGreaterThanOrEqual(1)
    expect(stemmedOn.data.hits[0].document.title).toContain('Raft')
    expect(stemmedOn.data.hits[0].match_kinds).toContain('stemmed')

    const stemmedOff = await (await featureTest().get('/api/demo/search?q=connections&stem=none&typos=0')).json<any>()
    expect(stemmedOff.data.found).toBe(0)
  })

  it('renders /docs index and every documentation page, and 404s unknown slugs', async () => {
    const idx = await renderView('docs/index.stx')
    expect(idx.status).toBe(200)
    for (const doc of docPages) {
      expect(idx.html).toContain(`/docs/${doc.slug}`)
      const page = await renderView('docs/[slug].stx', { slug: doc.slug })
      expect(page.status, doc.slug).toBe(200)
      expect(page.html, doc.slug).toContain(`>${doc.title}</h1>`)
    }
    expect((await renderView('docs/[slug].stx', { slug: 'does-not-exist' })).status).toBe(404)
  })

  it('serves a complete XML sitemap, OG card metadata, JSON-LD, robots.txt and llms.txt', async () => {
    const sitemapRes = await featureTest().get('/sitemap.xml')
    expect(sitemapRes.status).toBe(200)
    const xml = await sitemapRes.text()
    expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">')
    expect(xml).toContain('/compare/meilisearch</loc>')
    expect(xml).toContain('/docs/raft-and-clustering</loc>')
    expect(xml).toContain('/features/languages</loc>')

    const home = await renderView('index.stx')
    expect(home.html).toContain('property="og:image"')
    expect(home.html).toContain('/og-card.svg')
    expect(home.html).toContain('application/ld+json')
    expect(home.html).toContain('aria-label="Search site"')

    expect(existsSync(resolve('public/robots.txt'))).toBe(true)
    expect(existsSync(resolve('public/llms.txt'))).toBe(true)
    expect(existsSync(resolve('public/og-card.svg'))).toBe(true)
  })
})

describe('S7 Craft native desktop & mobile screens', () => {
  it('declares macOS menu-bar status config and a native screen file for each window', () => {
    expect(desktopConfig.macos.nativeScreens).toEqual(['Main', 'Settings', 'Status', 'Usage', 'Alerts'])
    expect(searchhqConfig.desktop.menuBar.enabled).toBe(true)
    expect(mobileConfig.ios.bundleId).toBe('org.searchhq.mobile')
    expect(mobileConfig.android.packageName).toBe('org.searchhq.mobile')

    for (const screen of desktopConfig.macos.nativeScreens)
      expect(existsSync(resolve('resources/native', `${screen}.stx`)), screen).toBe(true)
  })
})

const ZIG_SEARCH_BIN = '/Users/chris/Code/Libraries/zig-search/zig-out/bin/zig-search'

describe('S8 launch hardening: backup/restore drill & ops alerting', () => {
  it('dispatches structured alerts to ops@searchhq.org', async () => {
    clearOpsAlerts()
    const alert = await sendOpsAlert({
      severity: 'warning',
      category: 'cluster',
      subject: 'Replica lag elevated',
      message: 'eu-prod replica-1 lag reached 250ms',
    })
    expect(alert.to).toBe('ops@searchhq.org')
    expect(listRecentOpsAlerts()[0]?.subject).toBe('Replica lag elevated')
  })

  it('runs a real snapshot, SHA-256 checksum verify, and fresh-node restore drill against zig-search', async () => {
    if (!existsSync(ZIG_SEARCH_BIN))
      return
    const drill = await runBackupRestoreDrill({ binaryPath: ZIG_SEARCH_BIN })
    expect(drill.ok).toBe(true)
    expect(drill.restoredDocuments).toBe(drill.indexedDocuments)
    expect(drill.verifiedChecksums).toBe(drill.snapshotFiles)
    expect(drill.snapshotFiles).toBeGreaterThanOrEqual(2)
    expect(drill.searchVerified).toBe(true)
  }, 30_000)
})
