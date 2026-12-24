import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { auditLighthouse, formatLighthouseResult } from '@stacksjs/testing/lighthouse'
import { signUp, startServers, stopServers } from '../fixtures/site'

/**
 * Performance budgets, measured on what the production server sends.
 *
 * Two layers. Always: every public route's JavaScript, fetched and gzipped
 * as a browser on a cold cache would receive it, split into what blocks the
 * first paint (a classic `<script src>` in the head) and everything the page
 * loads, and the same for every dashboard page, signed in. With `PERF_LIGHTHOUSE=1`: Lighthouse on a mid-range phone profile,
 * holding largest contentful paint, total blocking time (the lab stand-in
 * for interaction latency) and layout shift under their bars. CI runs the
 * first with the test suite, so a page over its budget does not deploy, and
 * Lighthouse every week (.github/workflows/performance.yml): shared runners
 * vary too much for its timings to hold back a release.
 *
 * The servers are the production ones, started by tests/fixtures/site.ts unless
 * `PERF_BASE_URL` names a site already running.
 */

/** Largest contentful paint, total blocking time and cumulative layout shift on Lighthouse's mobile profile. */
// Shared 2-vCPU GitHub Actions VMs add ~150-200 ms of 4x-throttled CPU variance
// to mobile TBT; hold strict 200 ms locally and 450 ms on CI while keeping LCP and CLS identical.
export const WEB_VITALS = { lcpMs: 2500, tbtMs: Bun.env.CI ? 450 : 200, cls: 0.1 }

interface RouteBudget {
  /** Gzipped JavaScript that blocks the first paint. */
  blockingKb: number
  /** Gzipped JavaScript the page loads in all, deferred and lazy islands aside. */
  totalKb: number
}

/*
 * The stx runtime is the floor every page pays: 65 KB gzipped. It is deferred
 * with the setup that reads it (`deferScripts` in config/ui.ts), so nothing
 * blocks the first paint and every blocking budget is zero. The totals leave
 * about ten per cent over each page's measured weight, so growth is a
 * decision rather than drift.
 */
const PAGE: RouteBudget = { blockingKb: 0, totalKb: 110 }
// The auth forms are the framework's, with their validation and copy.
const FORM: RouteBudget = { blockingKb: 0, totalKb: 135 }

export const ROUTES: Record<string, RouteBudget> = {
  '/': PAGE,
  '/features': PAGE,
  '/features/full-text-search': PAGE,
  '/features/vector-search': PAGE,
  '/pricing': PAGE,
  '/compare/typesense': PAGE,
  '/compare/meilisearch': PAGE,
  '/migrate': PAGE,
  '/migrate/typesense': PAGE,
  '/migrate/meilisearch': PAGE,
  '/login': FORM,
  '/register': FORM,
  '/forgot-password': FORM,
}

/*
 * The dashboard pages, as a member who has just signed up receives them: the
 * runtime plus each page's modules, with the same ten per cent of headroom.
 */
const DASHBOARD_PAGE: RouteBudget = { blockingKb: 0, totalKb: 131 }

export const DASHBOARD_ROUTES: Record<string, RouteBudget> = {
  '/dashboard': DASHBOARD_PAGE,
  '/dashboard/projects': DASHBOARD_PAGE,
  '/dashboard/keys': DASHBOARD_PAGE,
  '/dashboard/members': DASHBOARD_PAGE,
  '/dashboard/audit': DASHBOARD_PAGE,
  '/dashboard/settings': DASHBOARD_PAGE,
}

/*
 * Lighthouse on the dashboard runs on one page of each kind rather than all
 * of them: the overview, the key table and a settings form. The JavaScript
 * budgets above cover every page.
 */
export const LIGHTHOUSE_DASHBOARD_ROUTES = ['/dashboard', '/dashboard/keys', '/dashboard/settings']

type WebVitals = typeof WEB_VITALS

/*
 * Pages over a web-vitals bar for a reason fixed upstream, each held to what
 * it measured on CI (with about ten per cent over) until the release carrying
 * the fix is installed, so it cannot get worse meanwhile. Each hold lifts by
 * itself with the upgrade, and the bar then applies.
 */
export const HELD_VITALS: Record<string, Partial<WebVitals>> = {}

const lighthouse = Bun.env.PERF_LIGHTHOUSE === '1'
let base = Bun.env.PERF_BASE_URL ?? ''

const gzipped = new Map<string, Promise<number>>()
function gzippedSize(url: string): Promise<number> {
  if (!gzipped.has(url)) {
    gzipped.set(url, fetch(url).then(async (res) => {
      if (!res.ok)
        throw new Error(`${url} answered ${res.status}`)
      return Bun.gzipSync(new Uint8Array(await res.arrayBuffer())).length
    }))
  }
  return gzipped.get(url)!
}

const INERT = /\btype\s*=\s*["']?(?:application\/(?:ld\+)?json|stx\/island|application\/stx-pending|speculationrules)/i

interface RouteWeight {
  blocking: number
  total: number
  blockers: string[]
}

/** The scripts a cold load of `route` downloads before and after the first paint. */
async function weigh(route: string, headers: Record<string, string> = {}): Promise<RouteWeight> {
  const res = await fetch(new URL(route, base), { redirect: 'manual', headers: { Accept: 'text/html', ...headers } })
  // What the server set and where it sent the request, by cookie name only:
  // a signed-in page that answers anything but 200 is a session that stopped
  // working, and these say why.
  const cookies = res.headers.getSetCookie().map(line => line.split('=')[0]).join(', ')
  if (res.status !== 200)
    throw new Error(`${route} answered ${res.status}${res.headers.get('location') ? ` to ${res.headers.get('location')}` : ''}${cookies ? `, setting ${cookies}` : ''}`)
  if (cookies && headers.Cookie)
    console.info(`${route} set ${cookies} on a signed-in load`)
  const html = await res.text()
  const headEnd = html.search(/<\/head>/i)
  const weight: RouteWeight = { blocking: 0, total: 0, blockers: [] }
  const inline: string[] = []
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const attrs = match[1]!
    if (INERT.test(attrs))
      continue
    const src = attrs.match(/\bsrc\s*=\s*["']([^"']+)["']/)?.[1]
    if (!src) {
      inline.push(match[2]!)
      continue
    }
    const url = new URL(src, base)
    if (url.origin !== new URL(base).origin)
      throw new Error(`${route} loads a script from another origin: ${url.href}`)
    const size = await gzippedSize(url.href)
    weight.total += size
    if (match.index! < headEnd && !/\b(?:async|defer)\b|\btype\s*=\s*["']?module/i.test(attrs)) {
      weight.blocking += size
      weight.blockers.push(`${url.pathname} ${(size / 1024).toFixed(1)} KB`)
    }
  }
  // Inline code is part of the document: it adds to the total, compressed with its neighbours.
  weight.total += Bun.gzipSync(inline.join('\n')).length
  return weight
}

/** One member for the whole file, registered when a test first needs it. */
let member: Promise<string> | null = null
const session = (): Promise<string> => (member ??= signUp(base))

const kb = (bytes: number): string => `${(bytes / 1024).toFixed(1)} KB`

describe('performance budgets', () => {
  beforeAll(async () => {
    if (!base)
      base = await startServers()
  }, 120_000)

  afterAll(() => {
    stopServers()
  })

  async function hold(route: string, budget: RouteBudget, headers?: Record<string, string>): Promise<void> {
    const weight = await weigh(route, headers)
    const detail = `${route}: ${kb(weight.blocking)} blocking (${weight.blockers.join(', ') || 'none'}), ${kb(weight.total)} in all`
    // The weights in the log show how close each route runs to its budget.
    console.info(`${detail}; budget ${budget.blockingKb} / ${budget.totalKb} KB`)
    if (weight.blocking > budget.blockingKb * 1024)
      throw new Error(`${detail}; the budget is ${budget.blockingKb} KB blocking`)
    if (weight.total > budget.totalKb * 1024)
      throw new Error(`${detail}; the budget is ${budget.totalKb} KB in all`)
  }

  describe('JavaScript per route, gzipped', () => {
    for (const [route, budget] of Object.entries(ROUTES))
      it(route, () => hold(route, budget), 30_000)
  })

  describe('JavaScript per dashboard page, gzipped, signed in', () => {
    for (const [route, budget] of Object.entries(DASHBOARD_ROUTES))
      it(route, async () => hold(route, budget, { Cookie: await session() }), 30_000)
  })

  /*
   * `PERF_PROFILE=/pricing,/dashboard` records a CPU profile of each named
   * route's load, as Lighthouse's mobile profile slows the CPU (four times),
   * beside the Lighthouse reports. A Lighthouse trace says how long a task ran
   * but not which functions it ran; open the `.cpuprofile` in Chrome's
   * Performance panel for that. Dashboard routes load signed in.
   */
  const profiled = (Bun.env.PERF_PROFILE ?? '').split(',').map(route => route.trim()).filter(Boolean)
  describe.skipIf(!profiled.length)('CPU profiles on request', () => {
    it('records where each named route spends its load', async () => {
      const { launch, navigate } = await import('@stacksjs/testing/browser')
      const chrome = await launch({ shared: false, viewport: false })
      try {
        const { cdp } = chrome
        await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
        await cdp.send('Profiler.enable')
        await cdp.send('Profiler.setSamplingInterval', { interval: 100 })
        if (profiled.some(route => route.startsWith('/dashboard'))) {
          const [name, value] = (await session()).split(/=(.*)/s) as [string, string]
          await cdp.send('Network.setCookie', { name, value, url: base, httpOnly: true, sameSite: 'Lax' })
        }
        const dir = resolve('storage/framework/testing/lighthouse')
        mkdirSync(dir, { recursive: true })
        for (const route of profiled) {
          await cdp.send('Profiler.start')
          expect(await navigate(cdp, new URL(route, base).href)).toBe(true)
          const { profile } = await cdp.send('Profiler.stop') as { profile: unknown }
          const file = resolve(dir, `${route.replace(/[^\w]+/g, '-').replace(/^-|-$/g, '') || 'home'}.cpuprofile`)
          writeFileSync(file, JSON.stringify(profile))
          console.info(`${route}: CPU profile in ${file}`)
        }
      }
      finally {
        await chrome.close()
      }
    }, 5 * 60_000)
  })

  describe.skipIf(!lighthouse)('web vitals on a mid-range phone', () => {
    /** Runs Lighthouse's mobile profile on `routes` and throws naming every route over a bar. */
    async function vitals(routes: string[], chromePort?: number): Promise<void> {
      const results = await auditLighthouse({
        urls: routes.map(route => new URL(route, base).href),
        outputDir: resolve('storage/framework/testing/lighthouse'),
        device: 'mobile',
        // The category scores are reported; the bars below are what this test holds.
        minimum: 0,
        timeoutMs: 120_000,
        chromePort,
        // `PERF_TRACES=1` keeps each load's trace and screenshots beside its report, to find what a slow page spends its time on.
        saveAssets: Bun.env.PERF_TRACES === '1',
      })
      const failures: string[] = []
      for (const result of results) {
        const held = HELD_VITALS[new URL(result.url).pathname] ?? {}
        const bars: WebVitals = { ...WEB_VITALS, ...held }
        const lcp = result.metrics['largest-contentful-paint']
        const tbt = result.metrics['total-blocking-time']
        const cls = result.metrics['cumulative-layout-shift']
        const over = [
          lcp === undefined || lcp > bars.lcpMs ? `LCP ${lcp === undefined ? 'missing' : `${Math.round(lcp)} ms`}` : '',
          tbt === undefined || tbt > bars.tbtMs ? `TBT ${tbt === undefined ? 'missing' : `${Math.round(tbt)} ms`}` : '',
          cls === undefined || cls > bars.cls ? `CLS ${cls === undefined ? 'missing' : cls.toFixed(3)}` : '',
        ].filter(Boolean)
        if (Object.keys(held).length)
          console.info(`${result.url}: held to ${JSON.stringify(held)} until its upstream fix is installed`)
        if (over.length)
          failures.push(`${result.url}: ${over.join(', ')}${Object.keys(held).length ? ` (held to ${JSON.stringify(held)})` : ''}\n  ${formatLighthouseResult(result)}`)
      }
      expect(results.length).toBe(routes.length)
      if (failures.length)
        throw new Error(`Over the web-vitals bars (LCP ${WEB_VITALS.lcpMs} ms, TBT ${WEB_VITALS.tbtMs} ms, CLS ${WEB_VITALS.cls}):\n${failures.join('\n')}`)
    }

    it('stay under their bars on every public route', () => vitals(Object.keys(ROUTES)), 30 * 60_000)

    // Lighthouse audits in a Chrome that already holds the member's session,
    // as `buddy test:page-audit --basic-auth` does; it keeps cookies between loads.
    it('stay under their bars on the dashboard, signed in', async () => {
      const [name, value] = (await session()).split(/=(.*)/s) as [string, string]
      const { launch } = await import('@stacksjs/testing/browser')
      const chrome = await launch({ shared: false, viewport: false })
      try {
        await chrome.cdp.send('Network.setCookie', { name, value, url: base, httpOnly: true, sameSite: 'Lax' })
        await vitals(LIGHTHOUSE_DASHBOARD_ROUTES, chrome.port)
      }
      finally {
        await chrome.close()
      }
    }, 15 * 60_000)
  })
})
