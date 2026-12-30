import { describe, expect, it } from 'bun:test'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { loadStxConfig, renderTemplate } from '@stacksjs/stx'
import { docPages } from '../../resources/data/docs'
import { privacySections, termsSections } from '../../resources/data/legal'
import { ENGINE_IDS, engines } from '../../resources/data/engines'
import { FEATURE_SLUGS, featureFamilies, features } from '../../resources/data/features'
import { dashboardGroups, footerGroups, marketingLinks } from '../../resources/data/navigation'
import searchhq from '../../config/searchhq'
import { clusterRates, estimatePricing, planCards, pricingQuestions } from '../../resources/data/pricing'

/**
 * The marketing pages: home, the feature pages and the header menu that
 * lists them, pricing, the comparison pages and the migration guides.
 *
 * Two promises are kept here. A page says where a thing can be used today, and
 * states a measurement only from a recorded run; and every price is the one
 * billing charges, read from config/searchhq.ts.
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
  // Search engines and link previews read the page as it is served.
  it('serves the first samples, estimate and script as text, not as templates', async () => {
    const start = estimatePricing({ hosting: 'pool', documents: 250_000, monthlySearches: 1_000_000, vectorDims: 0, provider: 'aws', consensus: 'single-writer', replicas: 1, clusters: 1 })
    const served: Array<[string, Record<string, string>, string[]]> = [
      ['index.stx', {}, ['>runing shoes<', '>Trail running shoes<', '&lt;searchhq-search-box']],
      ['pricing.stx', {}, [`>$${Math.round(start.totalUsd)}<`, `>${start.tier.name} plan<`]],
      ['migrate/[engine].stx', { engine: 'typesense' }, ['set -eu']],
      ['demo.stx', {}, ['>Searching<']],
      ['status/index.stx', {}, ['>Checking now<', '>Check again<']],
    ]
    for (const [view, params, texts] of served) {
      const { html } = await page(view, params)
      const body = html.replace(/<script[\s\S]*?<\/script>/g, '')
      for (const text of texts)
        expect(body, view).toContain(text)
    }
  })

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
        expect(html, feature.slug).toContain(`data-status="${feature.availability?.ready === false ? 'planned' : 'available'}"`)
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
      {
        const { status, html } = await page('features/[feature].stx', { feature: slug })
        expect(status).toBe(404)
        expect(html).toContain('not found</h1>')
        expect(html).toContain('content="noindex, nofollow"')
      }
    })
  })

  describe('the home page', () => {
    it('showcases zig-search architecture, BYOC cloud provisioning, API preview and links onward', async () => {
      const { status, html } = await page('index.stx')
      expect(status).toBe(200)
      expect(html).toContain('id="home-title"')
      expect(html).toContain('data-status="launch-ready"')
      expect(html).toContain('SearchHQ plans a cluster for your')
      expect(html).toContain('>OS page cache<')
      for (const href of ['/features', '/pricing', '/demo', '/benchmarks', '/compare/typesense', '/compare/meilisearch', '/migrate', '/register'])
        expect(html, href).toContain(`href="${href}"`)
      for (const family of featureFamilies)
        expect(html).toContain(`href="/features#${family.id}"`)
    })
  })

  describe('pricing', () => {
    it('renders the plans billing charges, the cluster rates and the estimator, on the site layout', async () => {
      const { status, html } = await page('pricing.stx')
      expect(status).toBe(200)
      expect(html).toContain('<title>Pricing')
      expect(html).toContain('rel="canonical"')
      expect(html).toContain('data-pricing="calculator"')
      expect(html).toContain('data-pricing="estimate"')
      expect(html).toContain('data-pricing="cluster-rates"')
      for (const plan of planCards) {
        expect(html, plan.id).toContain(`id="plan-${plan.id}"`)
        expect(html, plan.id).toContain(`data-price="${plan.id}">${plan.price}<`)
      }
      for (const row of clusterRates)
        expect(html, row.id).toContain(`data-size="${row.id}"`)
      const text = visibleText(html)
      for (const item of pricingQuestions)
        expect(text).toContain(item.question)
      // No plan, discount or command the product does not have.
      for (const gone of ['Hobby', 'Business', 'Annual', '-20%', 'bughq'])
        expect(text, gone).not.toContain(gone)
    })

    it('quotes no price of its own on the home page', async () => {
      const text = visibleText((await page('index.stx')).html)
      const free = searchhq.pool.tiers.free
      expect(text).toContain(`${free.includedSearches.toLocaleString('en-US')} searches a month`)
      for (const gone of ['$19', '100k docs'])
        expect(text, gone).not.toContain(gone)
    })
  })

  describe('the estimator', () => {
    const dedicated = (documents: number) => estimatePricing({ hosting: 'dedicated', documents, monthlySearches: 1_000_000, vectorDims: 0 })

    it('says when no node size holds the workload, instead of quoting the largest', () => {
      expect(dedicated(1_000_000)).toMatchObject({ fits: true })
      const tooBig = dedicated(5_000_000_000)
      expect(tooBig.fits).toBe(false)
      expect(tooBig.notes[0]).toContain('too low')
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

    it('says plainly that Algolia\'s client library does not work with SearchHQ', async () => {
      for (const view of ['compare/[engine].stx', 'migrate/[engine].stx']) {
        const text = visibleText((await page(view, { engine: 'algolia' })).html)
        expect(text, view).toMatch(/Algolia.s client library does not work with/)
        expect(text, view).not.toMatch(/Algolia-compatible|Drop-in Algolia|two lines|Keep your existing client/)
      }
    })

    it('answers 404 for an engine it has no page for', async () => {
      for (const view of ['compare/[engine].stx', 'migrate/[engine].stx'])
      {
        const { status, html } = await page(view, { engine: 'elasticsearch' })
        expect(status, view).toBe(404)
        expect(html).toContain('not found</h1>')
        expect(html).toContain('content="noindex, nofollow"')
      }
    })
  })

  describe('what the pages may claim', () => {
    it('keeps llms.txt to the pages, plans and limits there are', () => {
      const text = readFileSync(resolve('public/llms.txt'), 'utf8')
      expect(text).toContain(`Features (${features.length} pages)`)
      const short = (n: number) => n < 1_000_000 ? n.toLocaleString('en-US') : `${n / 1_000_000}M`
      for (const tier of Object.values(searchhq.pool.tiers)) {
        const line = text.split('\n').find(line => line.startsWith(`- **${tier.name} ($${tier.monthlyCents / 100}/mo)**`)) ?? ''
        expect(line, tier.name).toContain(`${tier.maxProjects} projects, each with ${short(tier.maxDocuments)} documents in ${tier.maxCollections} collections`)
        expect(line, tier.name).toContain(`${short(tier.includedSearches)} searches/mo`)
      }
      for (const [, slug] of text.matchAll(/searchhq\.org\/docs\/([\w-]+)/g))
        expect(docPages.map(doc => doc.slug)).toContain(slug!)
    })

    it('never says SearchHQ creates machines, or that a limit refuses API searches', async () => {
      const everything = [JSON.stringify({ features, engines, docPages, pricingQuestions, planCards }), readFileSync(resolve('public/llms.txt'), 'utf8')]
      for (const [view, params] of MARKETING_VIEWS)
        everything.push(visibleText((await page(view, params)).html))
      for (const text of everything) {
        expect(text).not.toMatch(/\b(?:we|searchhq|ts-cloud)\s+(?:(?:handles?|will)\s+)?provision/i)
        expect(text).not.toMatch(/searches[^.]*\brefused\b|flat[- ](?:fee|rate|monthly)|origin restricted|ip restricted/i)
      }
    })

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

describe('what search engines are told', () => {
  const jsonLd = (html: string) => JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? '{"@graph":[]}')['@graph'] as any[]

  it('offers the plans that can be taken, and the questions each page answers', async () => {
    const home = jsonLd((await page('index.stx')).html)
    const open = Object.values(searchhq.pool.tiers).filter(tier => searchhq.pool.paidTiersEnabled || !tier.comingSoon)
    expect(home.find(item => item['@type'] === 'SoftwareApplication').offers.map((offer: any) => offer.name)).toEqual(open.map(plan => plan.name))
    const pricing = jsonLd((await page('pricing.stx')).html)
    expect(pricing[0].mainEntity.map((item: any) => item.name)).toEqual(pricingQuestions.map(item => item.question))
  })

  it('gives nested pages a path back, and an unnamed page no canonical address', async () => {
    const feature = features[0]!
    const { html } = await page('features/[feature].stx', { feature: feature.slug })
    expect(jsonLd(html)[0].itemListElement.map((item: any) => item.name)).toEqual(['Features', feature.name])
    expect(html).toContain('og-card.jpg')
  })

  it('lists every dynamic page in the sitemap the site serves', async () => {
    const { config } = await import('@stacksjs/config')
    const included = (config.app as any).seo.sitemap.include as string[]
    for (const path of [...FEATURE_SLUGS.map(slug => `/features/${slug}`), ...docPages.map(doc => `/docs/${doc.slug}`), ...ENGINE_IDS.flatMap(id => [`/compare/${id}`, `/migrate/${id}`])])
      expect(included, path).toContain(path)
  })

  it('has the terms and the privacy policy signing up asks about', async () => {
    for (const [view, sections] of [['privacy.stx', privacySections], ['terms.stx', termsSections]] as const) {
      const { status, html } = await page(view)
      expect(status, view).toBe(200)
      for (const section of sections)
        expect(visibleText(html), view).toContain(section.heading)
    }
    const register = (await page('register.stx')).html
    expect(register).toContain('href="/terms"')
    expect(register).toContain('href="/privacy"')
  })
})
