import { describe, expect, it } from 'bun:test'
import { existsSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { config } from '@stacksjs/config'
import { loadStxConfig, renderTemplate } from '@stacksjs/stx'
import { featureTest } from '@stacksjs/testing'
import { runBackupRestoreDrill } from '../../app/Support/backupDrill'
import { clearOpsAlerts, listRecentOpsAlerts, sendOpsAlert } from '../../app/Support/opsAlerts'
import desktopConfig from '../../config/desktop'
import mobileConfig from '../../config/mobile'
import { engineComparison, mapshqRun, searchKinds } from '../../resources/data/benchmarks'
import { docPages } from '../../resources/data/docs'
import { ENGINE_BIN } from '../fixtures/engine'

async function renderView(view: string, params: Record<string, string> = {}) {
  const context: Record<string, unknown> = { params }
  const html = await renderTemplate(resolve('resources/views', view), { options: await loadStxConfig(), context })
  return { status: Number(context.__stxResponseStatus ?? 200), html }
}

describe('S6 benchmarks, instant-search demo & docs', () => {
  it('renders /benchmarks with zig-search, Typesense and Meilisearch, and the command to repeat it', async () => {
    const { status, html } = await renderView('benchmarks.stx')
    expect(status).toBe(200)
    expect(html).toContain(engineComparison.command)
    expect(html).toContain('data-comparison="vector"')
    for (const id of ['mixed', 'throughput', 'import', 'memory', 'disk', 'write']) {
      const card = html.split(`data-measure="${id}"`)[1]?.split('</figure>')[0] ?? ''
      for (const name of ['zig-search', `Typesense ${engineComparison.typesense.version}`, `Meilisearch ${engineComparison.meilisearch.version}`])
        expect(card, id).toContain(`>${name}</dt>`)
    }
  })

  it('says when and on what the engines were compared, and shows every search of each', async () => {
    const { html } = await renderView('benchmarks.stx')
    expect(html).toContain('recorded on December 26, 2026')
    expect(html).toContain(`href="${engineComparison.reportUrl}"`)
    for (const run of [engineComparison.zigSearch, engineComparison.zigSearchTypesense, engineComparison.zigSearchMeilisearch, engineComparison.typesense, engineComparison.meilisearch]) {
      expect(run.queries.map(query => query.label)).toEqual(engineComparison.zigSearch.queries.map(query => query.label))
      expect(run.queries).toHaveLength(19)
    }
    // The plain names stand for the harness's searches by position.
    expect(searchKinds.map(kind => kind.id) as string[]).toEqual(mapshqRun.engines[0].queries.map(query => query.id))
    for (const kind of searchKinds)
      expect(html).toContain(kind.name)
  })

  it('opens with how much faster and smaller zig-search was, and says where it is level', async () => {
    const { html } = await renderView('benchmarks.stx')
    const headline = html.split('data-headline="engines"')[1]?.split('</dl>')[0] ?? ''
    for (const times of ['15×', '4.7×', '18×', '9.2×', '2.9×', '2.8×', '6.1×', '9.0×'])
      expect(headline).toContain(`>${times}</span>`)
    // A tie, as the page says: neither is a quarter faster than the other.
    const writes = engineComparison.typesense.liveUpsert.p50Ms / engineComparison.zigSearch.liveUpsert.p50Ms
    expect(writes).toBeGreaterThan(0.8)
    expect(writes).toBeLessThan(1.25)
    expect(html).toContain('Changing a single document takes about as long as on Typesense')
  })

  it('renders the MapsHQ release run beside Typesense and Meilisearch, and the targets it met and missed', async () => {
    const { status, html } = await renderView('benchmarks.stx')
    expect(status).toBe(200)
    expect(html).toContain(`data-dataset="${mapshqRun.dataset.name}"`)
    expect(html).toContain(`${mapshqRun.dataset.documents.toLocaleString()} real streets`)
    expect(html).toContain('Typesense 30.2')
    expect(html).toContain(`href="/benchmark-data/mapshq-${mapshqRun.release}.json"`)
    expect(existsSync(resolve(`public/benchmark-data/mapshq-${mapshqRun.release}.json`))).toBe(true)
    const throughput = html.split('data-measure="streets-throughput"')[1]?.split('</figure>')[0] ?? ''
    for (const name of ['zig-search', 'Typesense 30.2', 'Meilisearch 1.60.0'])
      expect(throughput).toContain(`>${name}</dt>`)
    expect(html).toContain('3 met, 1 partly met, 1 missed, 1 not measured')
    expect(html).toContain('Typesense was faster in 3 of the 19')
    expect(html).toContain('Meilisearch was faster in 1, a long word with two typos')
    expect(html).toContain(`${mapshqRun.engines[0].importDocsPerSec.toLocaleString()} docs/s`)
    expect(mapshqRun.engines.map(e => e.engine)).toEqual(['zig-search', 'zig-search (Typesense API)', 'zig-search (Meilisearch API)', 'Typesense', 'Meilisearch'])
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
    expect(home.html).toContain('/og-card.jpg')
    expect(home.html).toContain('application/ld+json')
    expect(home.html).toContain('aria-label="Search site"')

    expect(existsSync(resolve('public/robots.txt'))).toBe(true)
    expect(existsSync(resolve('public/llms.txt'))).toBe(true)
    // Chat apps leave out a preview image that is large.
    expect(statSync(resolve('public/og-card.jpg')).size).toBeLessThan(200_000)
    expect(home.html).toContain('href="/apple-touch-icon.png"')
    expect(existsSync(resolve('public/apple-touch-icon.png'))).toBe(true)
  })
})

describe('S7 Craft native desktop & mobile screens', () => {
  it('declares macOS menu-bar status config and a native screen file for each window', () => {
    expect(desktopConfig.macos.nativeScreens).toEqual(['Main', 'Settings', 'Tray'])
    expect(desktopConfig.macos.statusItems[0]!.popover.screen).toBe('Tray')
    expect(mobileConfig.ios.bundleId).toBe('org.searchhq.mobile')
    expect(mobileConfig.android.packageName).toBe('org.searchhq.mobile')

    for (const screen of desktopConfig.macos.nativeScreens)
      expect(existsSync(resolve('resources/native', `${screen}.stx`)), screen).toBe(true)
  })
})

describe('S8 launch hardening: backup/restore drill & ops alerting', () => {
  it('sends alerts to the configured operator', async () => {
    clearOpsAlerts()
    const alert = await sendOpsAlert({
      severity: 'warning',
      category: 'cluster',
      subject: 'Replica lag elevated',
      message: 'eu-prod replica-1 lag reached 250ms',
    })
    expect(alert.to).toBe(config.searchhq.ops.alertEmail)
    expect(listRecentOpsAlerts()[0]?.subject).toBe('Replica lag elevated')
  })

  it.skipIf(!ENGINE_BIN)('runs a real snapshot, SHA-256 checksum verify, and fresh-node restore drill against zig-search', async () => {
    const drill = await runBackupRestoreDrill({ binaryPath: ENGINE_BIN })
    expect(drill.ok).toBe(true)
    expect(drill.restoredDocuments).toBe(drill.indexedDocuments)
    expect(drill.verifiedChecksums).toBe(drill.snapshotFiles)
    expect(drill.snapshotFiles).toBeGreaterThanOrEqual(2)
    expect(drill.searchVerified).toBe(true)
  }, 30_000)
})
