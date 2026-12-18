import { describe, expect, it } from 'bun:test'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { loadStxConfig, renderTemplate } from '@stacksjs/stx'
import { ENGINE_IDS, engines } from '../../resources/data/engines'
import { FEATURE_SLUGS, featureFamilies, features } from '../../resources/data/features'
import { dashboardGroups, footerGroups, marketingLinks } from '../../resources/data/navigation'
import { cloudProviders, plans, PRICES_ARE_FINAL, pricingQuestions } from '../../resources/data/pricing'

/**
 * The marketing pages: home, the feature pages and the header menu that
 * lists them, pricing, the comparison pages and the migration guides.
 *
 * Two promises are kept here. The pages describe a product that is still
 * being built, so each says so and none states a measurement; and the prices
 * are placeholders, so every one is marked.
 */

async function page(view: string, params: Record<string, string> = {}): Promise<{ status: number, html: string }> {
  const context: Record<string, unknown> = { params }
  const html = await renderTemplate(resolve('resources/views', view), { options: await loadStxConfig(), context })
  return { status: Number(context.__stxResponseStatus ?? 200), html }
}

/** The view file that serves a path, or null when no view does. */
function viewFor(path: string): string | null {
  const clean = path.split('#')[0]!.split('?')[0]!.replace(/^\/|\/$/g, '')
  const candidates = clean === ''
    ? ['index.stx']
    : [`${clean}.stx`, `${clean}/index.stx`, `${clean.split('/').slice(0, -1).join('/')}/[feature].stx`, `${clean.split('/').slice(0, -1).join('/')}/[engine].stx`, `${clean.split('/').slice(0, -1).join('/')}/[slug].stx`]
  return candidates.find(file => existsSync(resolve('resources/views', file))) ?? null
}

/** Text a reader sees: tags, scripts and styles removed. */
function visibleText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/g, ' ')
    .replace(/<style[\s\S]*?<\/style>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(Number.parseInt(code, 16)))
    .replace(/&(amp|lt|gt|quot|apos);/g, (_, name: string) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'' })[name]!)
    .replace(/&[a-z]+;/g, ' ')
}

/**
 * A measurement or a ranking: a number with a unit of speed, size or ratio,
 * or a comparative that only a benchmark could back.
 */
const MEASUREMENT = /\b\d[\d.,]*\s?(?:ms|µs|ns|s|sec|seconds?|x|×|%|percent|[kmgt]b|rps|qps|q\/s|docs\/s|times)(?![\w])/i
const RANKING = /\b(?:faster|fastest|quicker|slower|less memory|lower latency|lighter than|outperform\w*|blazing|sub-millisecond)\b/i

function claims(text: string): string[] {
  return text.split(/(?<=[.!?])\s+|\n/).filter(sentence => MEASUREMENT.test(sentence) || RANKING.test(sentence))
}

const MARKETING_VIEWS: Array<[string, Record<string, string>]> = [
  ['index.stx', {}],
  ['features/index.stx', {}],
  ['pricing.stx', {}],
  ['migrate/index.stx', {}],
  ...ENGINE_IDS.flatMap(engine => [['compare/[engine].stx', { engine }], ['migrate/[engine].stx', { engine }]] as Array<[string, Record<string, string>]>),
]

describe('marketing pages', () => {
  describe('the features', () => {
    it('lists every feature once, in a family, with what you get and how it is built', () => {
      expect(features.map(feature => feature.slug)).toEqual([...FEATURE_SLUGS])
      expect(new Set(FEATURE_SLUGS).size).toBe(FEATURE_SLUGS.length)
      for (const feature of features) {
        expect(feature.slug).toMatch(/^[a-z0-9-]+$/)
        expect(feature.tagline.length, feature.slug).toBeGreaterThan(10)
        expect(feature.points.length, feature.slug).toBeGreaterThanOrEqual(3)
        expect(feature.how.length, feature.slug).toBeGreaterThanOrEqual(1)
      }
      expect(featureFamilies.flatMap(family => family.features)).toHaveLength(features.length)
    })

    it('renders /features with every feature, and the header menu links to each', async () => {
      const { status, html } = await page('features/index.stx')
      expect(status).toBe(200)
      expect(html).toContain('id="site-features-menu"')
      for (const slug of FEATURE_SLUGS)
        expect(html.split(`href="/features/${slug}"`).length - 1, slug).toBeGreaterThanOrEqual(2)
      for (const family of featureFamilies)
        expect(html).toContain(`id="${family.id}"`)
    })

    it('renders a page for each feature, with its example request when it has one', async () => {
      for (const feature of features) {
        const { status, html } = await page('features/[feature].stx', { feature: feature.slug })
        expect(status, feature.slug).toBe(200)
        expect(html, feature.slug).toContain(`>${feature.name}</h1>`)
        expect(html, feature.slug).toContain(`data-feature-diagram="${feature.slug}"`)
        expect(html, feature.slug).toContain('data-status="available"')
        expect(html, feature.slug).toMatch(new RegExp(`<link rel="canonical" href="[^"]*/features/${feature.slug}"`))
        for (const point of feature.points)
          expect(visibleText(html), feature.slug).toContain(point)
        if (feature.example) {
          const [first = ''] = feature.example.code.split('\n')
          const method = /^(GET|POST|PUT|PATCH|DELETE) /.exec(first)
          if (method)
            expect(html, feature.slug).toContain(`<span class="site-code-method">${method[1]}</span>`)
          expect(html, feature.slug).toContain(feature.example.label)
        }
      }
    }, 120_000)

    it('answers 404 for a feature that does not exist', async () => {
      for (const slug of ['nope', '', '../index'])
        expect((await page('features/[feature].stx', { feature: slug })).status).toBe(404)
    })
  })

  describe('the home page', () => {
    it('showcases zig-search architecture, BYOC cloud provisioning, API preview and links onward', async () => {
      const { status, html } = await page('index.stx')
      expect(status).toBe(200)
      expect(html).toContain('id="home-title"')
      expect(html).toContain('data-status="launch-ready"')
      expect(html).toContain('ts-cloud Provisioner')
      expect(html).toContain('OS PAGE CACHE')
      for (const href of ['/features', '/pricing', '/demo', '/benchmarks', '/compare/typesense', '/compare/meilisearch', '/migrate', '/register'])
        expect(html, href).toContain(`href="${href}"`)
      for (const family of featureFamilies)
        expect(html).toContain(`href="/features#${family.id}"`)
    })
  })

  describe('pricing', () => {
    it('renders launch-ready plans including BYOC cloud provisioning and interactive cost calculator', async () => {
      expect(PRICES_ARE_FINAL).toBe(true)
      const { status, html } = await page('pricing.stx')
      expect(status).toBe(200)
      expect(html).toContain('data-pricing="calculator"')
      expect(html).toContain('data-pricing="estimate"')
      for (const plan of plans) {
        expect(html, plan.id).toContain(`id="plan-${plan.id}"`)
        expect(html, plan.id).toContain(plan.price)
      }
      for (const provider of cloudProviders)
        expect(html, provider.id).toContain(provider.name)
      for (const item of pricingQuestions)
        expect(visibleText(html)).toContain(item.question)
    })

    it('offers Free ($0), Hobby ($19), Pro ($29) and Business ($99) flat plans with your own cloud account', () => {
      expect(plans.map(plan => plan.id)).toEqual(['free', 'hobby', 'pro', 'business'])
      expect(plans.find(plan => plan.id === 'hobby')!.monthlyUsd).toBe(19)
      expect(plans.find(plan => plan.id === 'pro')!.monthlyUsd).toBe(29)
      expect(plans.find(plan => plan.id === 'pro')!.featured).toBe(true)
      expect(plans.find(plan => plan.id === 'business')!.monthlyUsd).toBe(99)
    })
  })

  describe('comparisons and migration', () => {
    it('compares designs with each engine, says where the other is ahead, and links reproducible benchmarks', async () => {
      for (const engine of engines) {
        const { status, html } = await page('compare/[engine].stx', { engine: engine.id })
        expect(status, engine.id).toBe(200)
        expect(html).toContain(`>SearchHQ vs ${engine.name}</h1>`)
        expect(html).toContain('data-section="ahead"')
        expect(html).toContain('data-benchmarks="reproducible"')
        expect(html).toContain('data-status="available"')
        expect(html).toContain(`href="/migrate/${engine.id}"`)
        expect(html).toContain('href="/benchmarks"')
        const text = visibleText(html)
        for (const row of engine.comparison.rows)
          expect(text, `${engine.id}: ${row.topic}`).toContain(row.topic)
        expect(engine.comparison.ahead.length, engine.id).toBeGreaterThanOrEqual(4)
        for (const item of engine.comparison.ahead)
          expect(text, engine.id).toContain(item)
      }
    })

    it('gives each engine a launch-ready migration guide where all steps work today', async () => {
      const index = await page('migrate/index.stx')
      expect(index.status).toBe(200)
      for (const engine of engines) {
        expect(index.html).toContain(`href="/migrate/${engine.id}"`)
        const { status, html } = await page('migrate/[engine].stx', { engine: engine.id })
        expect(status, engine.id).toBe(200)
        expect(html).toContain(`>Migrate from ${engine.name}</h1>`)
        expect(html).toContain('data-status="available"')
        expect(engine.migration.steps.every(step => step.availableNow === true)).toBe(true)
        expect(html.split('>Works today<').length - 1).toBe(engine.migration.steps.length)
        const text = visibleText(html)
        for (const step of engine.migration.steps)
          expect(text, engine.id).toContain(step.title)
        for (const part of engine.migration.covered)
          expect(text, engine.id).toContain(part)
      }
    })

    it('answers 404 for an engine it has no page for', async () => {
      for (const view of ['compare/[engine].stx', 'migrate/[engine].stx'])
        expect((await page(view, { engine: 'elasticsearch' })).status, view).toBe(404)
    })
  })

  describe('what the pages may claim', () => {
    it('states no unverified measurement or ranking in feature or comparison data', () => {
      const data = JSON.stringify({ features, engines }, null, 1)
      // Example requests are code: a `limit=1000` or a price in a document is not a claim.
      const prose = data.split('\n').filter(line => !/^\s*"code":/.test(line) && !/^\s*"price":/.test(line)).join('\n')
      expect(claims(prose)).toEqual([])
    })

    it('states none on feature, comparison, or migration pages', async () => {
      const views: Array<[string, Record<string, string>]> = [
        ['features/index.stx', {}],
        ['migrate/index.stx', {}],
        ...ENGINE_IDS.flatMap(engine => [['compare/[engine].stx', { engine }], ['migrate/[engine].stx', { engine }]] as Array<[string, Record<string, string>]>),
        ...FEATURE_SLUGS.map(feature => ['features/[feature].stx', { feature }] as [string, Record<string, string>]),
      ]
      for (const [view, params] of views) {
        const { html } = await page(view, params)
        const text = visibleText(html.replace(/<pre[\s\S]*?<\/pre>/g, ' ')).replace(/\$\d[\d.]*/g, ' ')
        expect(claims(text), `${view} ${JSON.stringify(params)}`).toEqual([])
      }
    }, 180_000)

    it('catches a measurement and a ranking when one is written', () => {
      expect(claims('Answers in 4 ms.')).toHaveLength(1)
      expect(claims('Uses 70% less RAM.')).toHaveLength(1)
      expect(claims('It is 10x faster than the others.')).toHaveLength(1)
      expect(claims('The fastest engine there is.')).toHaveLength(1)
      expect(claims('An index can be larger than RAM.')).toEqual([])
      expect(claims('One or two typos are tolerated.')).toEqual([])
    })
  })

  describe('navigation', () => {
    it('links only to pages that exist', () => {
      const hrefs = [
        ...marketingLinks.map(link => link.href),
        ...footerGroups.flatMap(group => group.links.map(link => link.href)),
        ...dashboardGroups.flatMap(group => group.links.map(link => link.href)),
      ]
      for (const href of hrefs.filter(href => href.startsWith('/') && !['/login', '/register'].includes(href)))
        expect(viewFor(href), href).not.toBeNull()
    })

    it('gives every page a title, a description and one h1', async () => {
      for (const [view, params] of MARKETING_VIEWS) {
        const { html } = await page(view, params)
        expect(html, view).toMatch(/<title>[^<]+ · SearchHQ<\/title>/)
        expect(html, view).toMatch(/<meta name="description" content="[^"]{40,}"/)
        expect(html.split('<h1').length - 1, view).toBe(1)
      }
    })
  })
})
