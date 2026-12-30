/**
 * The Rex-style homepage: server-side highlighting, the scene's timing data,
 * and the CSS contract index.stx relies on.
 *
 * The homepage ships no script of its own. Tabs, the step accordion and
 * Play/Pause are radios and a checkbox that resources/data/home-css.ts drives
 * with `:checked` sibling selectors, so an id that drifts between the data,
 * the markup and the stylesheet breaks a control silently. These tests pin
 * that contract, the line budgets that keep the panes from clipping, the
 * claims the story makes about the product, and the no-dash rule.
 */
import { describe, expect, test } from 'bun:test'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import theme from '../../config/css'
import { loadCssEngine } from '../../node_modules/@stacksjs/stx/dist/dev-server/ts-css.js'
import { mergeCssConfig } from '../../node_modules/@stacksjs/stx/dist/ts-css-config.js'
import { ensureMemNamespace, memPutDocuments, memSearch, resetMemoryPool } from '../../app/Support/pool/memory'
import { mapshqRun, searchKinds } from '../../resources/data/benchmarks'
import { docPages } from '../../resources/data/docs'
import { engineOperations } from '../../resources/data/engineApi'
import { ENGINE_IDS } from '../../resources/data/engines'
import { FEATURE_SLUGS, featureFamilies, features } from '../../resources/data/features'
import { heroSamples } from '../../resources/data/heroSamples'
import { escapeHtml, highlightCli, highlightJson, highlightPrompt, highlightRow, highlightTs, visibleText } from '../../resources/data/highlight'
import {
  BEATS,
  benchmarkEngines,
  boxHits,
  boxNote,
  boxQuery,
  COLLECTION,
  collectionActivity,
  collectionFields,
  collectionStatus,
  explorerTabs,
  faqs,
  freeAllowance,
  heroSnippet,
  LEFT_BUDGET,
  phoneHits,
  phoneKey,
  phoneQuery,
  phoneTyped,
  pillars,
  platformTargets,
  POOL,
  RIGHT_BUDGET,
  searchKeyStates,
  statusTone,
  storyDocuments,
  storyHits,
  storyQuery,
  terminalLines,
  terminalStats,
  timed,
  typingDuration,
  workflowSteps,
} from '../../resources/data/home'
import { HOME_STEP_IDS, HOME_TAB_IDS } from '../../resources/data/home-css'
import { fileSize, milliseconds } from '../../resources/functions/measurements'

const ROOT = join(import.meta.dir, '../..')
const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8')
const INDEX = read('resources/views/index.stx')
const PAGE = INDEX.slice(INDEX.indexOf('</script>'), INDEX.indexOf('@endsection'))
const CSS = ((theme as { preflights?: { getCSS: () => string }[] }).preflights ?? []).map(p => p.getCSS()).join('\n')
const HOME_START = CSS.indexOf('.home-bento {')
const DASHES = /[\u2013\u2014]/

async function generate(markup: string): Promise<string> {
  const engine = await loadCssEngine()
  if (!engine?.extractClasses)
    throw new Error('The installed STX CSS engine is required')
  const merged = mergeCssConfig(engine.defaultConfig || engine.config, theme)
  const generator = new engine.CSSGenerator(merged.config)
  for (const name of [...engine.extractClasses(markup)])
    generator.generate(name)
  return generator.toCSS(false, false)
}

/** The view that serves a path, as tests/feature/marketing.test.ts finds it. */
function viewFor(path: string): string | null {
  const clean = path.split('#')[0]!.split('?')[0]!.replace(/^\/|\/$/g, '')
  const parent = clean.split('/').slice(0, -1).join('/')
  const candidates = clean === ''
    ? ['index.stx']
    : [`${clean}.stx`, `${clean}/index.stx`, `${parent}/[feature].stx`, `${parent}/[engine].stx`, `${parent}/[slug].stx`]
  return candidates.find(file => existsSync(join(ROOT, 'resources/views', file))) ?? null
}

interface Request { method: string, path: string, headers: string[], body: string | null }

/** The requests a run of shell lines makes, with `$SHQ` and the pool's host read as the engine. */
function requests(lines: string[]): Request[] {
  const commands: string[] = []
  let current = ''
  for (const raw of lines) {
    const line = raw.replace(/^\$ /, '').trim()
    if (line.startsWith('#') || line.startsWith('{'))
      continue
    current += ` ${line.replace(/\\$/, '').trim()}`
    if (!line.endsWith('\\')) {
      commands.push(current.trim())
      current = ''
    }
  }
  if (current.trim())
    commands.push(current.trim())
  return commands.filter(command => command.startsWith('curl ')).map((command) => {
    const url = /curl (?:-X \w+ )?(\S+)/.exec(command)![1]!.replace(/^"|"$/g, '')
    const path = url.replace('$SHQ', '/v1').replace(POOL, '').split('?')[0]!
    const explicit = /-X (\w+)/.exec(command)?.[1]
    const body = /--json '([^']*)'/.exec(command)?.[1] ?? null
    const sends = /--json|--data-binary/.test(command)
    return { method: explicit ?? (sends ? 'POST' : 'GET'), path, headers: [...command.matchAll(/-H "([^"]+)"/g)].map(m => m[1]!), body }
  })
}

/** The engine operation a request reaches, or undefined. */
function operationFor(request: Request) {
  return engineOperations.find(op => op.method.toUpperCase() === request.method && new RegExp(`^${op.path.replace(/\{\w+\}/g, '[^/]+')}$`).test(request.path))
}

describe('server-side highlighting', () => {
  test('escapes markup before it is wrapped', () => {
    // Quotes stay literal on purpose: the output only ever lands in element
    // content, and the string tokenizers match on the quote characters.
    expect(escapeHtml('<a href="x">&</a>')).toBe('&lt;a href="x"&gt;&amp;&lt;/a&gt;')
    expect(highlightCli('echo "<script>"')).not.toContain('<script>')
    expect(highlightJson('{"a":"<b>"}')).not.toContain('<b>')
    expect(highlightTs('const a = "<b>"')).not.toContain('<b>')
    expect(highlightRow({ lead: '<i>', target: '<b>', result: '&', tail: '', tone: 'ok' })).not.toMatch(/<i>|<b>/)
    expect(highlightCli('<searchhq-search-box collection="products">')).toContain('&lt;searchhq-search-box')
  })

  test('the visible text survives highlighting unchanged', () => {
    for (const line of ['curl $SHQ/collections/products \\', '  --json \'{"q":"runing shoes"}\'', heroSnippet])
      expect(visibleText(highlightCli(line))).toBe(line)
    for (const line of ['{"put":3,"failed":0,...}', '{"found":2,"partial":false,"hits":[...]}'])
      expect(visibleText(highlightJson(line))).toBe(line)
    expect(visibleText(highlightPrompt('curl $SHQ/collections'))).toBe('$ curl $SHQ/collections')
  })

  test('tokens get their classes', () => {
    const cli = highlightCli('curl -X PUT $SHQ/collections/products --json \'{}\'')
    expect(cli).toContain('<span class="tok-cmd">curl</span>')
    expect(cli).toContain('<span class="tok-flag">-X</span>')
    expect(cli).toContain('<span class="tok-num">$SHQ</span>')
    expect(highlightCli('curl -H "Authorization: Bearer $ADMIN_KEY"')).toContain('<span class="tok-str">"Authorization: Bearer $ADMIN_KEY"</span>')
    const json = highlightJson('{"found":2,"partial":false}')
    expect(json).toContain('<span class="tok-prop">"found"</span>:')
    expect(json).toContain('<span class="tok-num">2</span>')
    expect(json).toContain('<span class="tok-bool">false</span>')
  })

  test('a list row carries its tone on the badge', () => {
    const html = highlightRow({ lead: 'HIT 1', target: 'Trail running shoes', result: '1 typo', tail: '', tone: 'ok' })
    expect(html).toContain('row-badge--ok')
    expect(visibleText(html)).toBe('HIT 1Trail running shoes1 typo')
  })
})

describe('scene timing', () => {
  test('typing time scales with length and stays within bounds', () => {
    expect(typingDuration(1)).toBe(260)
    expect(typingDuration(200)).toBe(900)
    const line = timed('hello', 120)
    expect(line.chars).toBe(5)
    expect(line.style).toBe(`--delay:${120}ms;--chars:5;--dur:${typingDuration(5)}ms`)
  })

  test('the story runs in order: create, created, import, stored, key, search, found, box, hits', () => {
    const order = [BEATS.create, BEATS.created, BEATS.import, BEATS.stored, BEATS.key, BEATS.search, BEATS.found, BEATS.box, BEATS.hits]
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    const delays = terminalLines.map(line => line.delayMs)
    expect([...delays].sort((a, b) => a - b)).toEqual(delays)
    // Each line finishes typing before the next one starts.
    for (let i = 1; i < terminalLines.length; i++)
      expect(terminalLines[i - 1]!.delayMs + terminalLines[i - 1]!.durMs).toBeLessThanOrEqual(terminalLines[i]!.delayMs)
  })

  test('the collection appears after its request, and fills after the documents land', () => {
    const line = (text: string) => terminalLines.find(item => item.text.includes(text))!
    const createBody = line('"fields"')
    expect(collectionStatus.map(state => [state.label, state.tone])).toEqual([['Empty', 'empty'], [`${storyDocuments.length} documents`, 'ready']])
    expect(collectionStatus[0]!.inMs).toBeGreaterThanOrEqual(createBody.delayMs + createBody.durMs)
    expect(collectionStatus[1]!.inMs).toBeGreaterThan(line('"put"').delayMs)
    expect(searchKeyStates.at(-1)!.inMs).toBe(BEATS.key)
    // The search-only key exists before the search that uses it starts.
    expect(BEATS.key).toBeLessThan(line('$SEARCH_KEY').delayMs)
    const stats = Object.fromEntries(terminalStats.map(stat => [stat.label, stat.states.map(state => [state.label, state.inMs])]))
    expect(stats).toEqual({
      Collections: [['0', 0], ['1', BEATS.created]],
      Documents: [['0', 0], [String(storyDocuments.length), BEATS.stored]],
      Keys: [['1', 0], ['2', BEATS.key]],
    })
  })

  test('the search box and the phone type after the terminal has its answer, and list the hits after that', () => {
    const found = terminalLines.at(-1)!
    expect(found.text).toContain(`"found":${storyHits.length}`)
    expect(boxQuery.delayMs).toBeGreaterThan(found.delayMs)
    expect(phoneTyped.delayMs).toBe(boxQuery.delayMs)
    for (const hit of [...boxHits, ...phoneHits])
      expect(hit.delayMs).toBeGreaterThanOrEqual(boxQuery.delayMs + boxQuery.durMs)
    expect(boxHits.map(hit => hit.text)).toEqual(storyHits)
    expect(phoneHits.map(hit => hit.text)).toEqual(storyHits)
    expect(phoneKey[0]!.delayMs).toBeGreaterThan(phoneHits.at(-1)!.delayMs)
    expect(collectionActivity.at(-1)!.text).toBe(`POST Searched, ${storyHits.length} hits`)
  })

  test('a badge is coloured by what it says', () => {
    expect(statusTone('3 documents')).toBe('ready')
    expect(statusTone('Empty')).toBe('empty')
  })

  test('left-pane lines fit 44 characters and right-pane lines fit 28', () => {
    const left = [...terminalLines, ...workflowSteps.flatMap(step => step.output)]
    const right = [...collectionActivity, ...boxHits, boxNote, ...phoneHits, ...phoneKey, phoneTyped, boxQuery, ...collectionFields.map(field => ({ text: `${field.label} ${field.value}` }))]
    for (const line of left) expect({ line: line.text, over: line.text.length > LEFT_BUDGET }).toEqual({ line: line.text, over: false })
    for (const line of right) expect({ line: line.text, over: line.text.length > RIGHT_BUDGET }).toEqual({ line: line.text, over: false })
  })
})

describe('the story is what the product does', () => {
  test('the engine finds the hits the scene shows, forgiving one typo, for the terminal and for the phone', () => {
    resetMemoryPool()
    const ns = ensureMemNamespace('home-story', { tier: 'free', maxCollections: 5, maxDocuments: 100, searchesPerSecond: 10 })
    ns.collections.set(COLLECTION, { schema: { name: COLLECTION, fields: ['title'] }, docs: new Map(), synonyms: new Map(), curations: new Map() })
    const stored = memPutDocuments('home-story', COLLECTION, storyDocuments)
    expect(terminalLines.find(line => line.text.startsWith('{"put"'))!.text).toBe(`{"put":${stored.put},"failed":${stored.failed},...}`)
    for (const query of [storyQuery, phoneQuery]) {
      const answer = memSearch(ns, COLLECTION, { q: query })
      expect(answer.hits.map(hit => hit.document.title)).toEqual(storyHits)
      expect(answer.hits.map(hit => hit.ranking?.typos)).toEqual(storyHits.map(() => 1))
      expect(terminalLines.at(-1)!.text).toContain(`"found":${answer.found}`)
    }
    resetMemoryPool()
    const steps = workflowSteps.find(step => step.id === 'searchbox')!.output.map(line => line.text)
    expect(steps.slice(1)).toEqual(storyHits.map((title, index) => `HIT ${index + 1}${title}1 typo`))
  })

  test('every request in the terminal and the steps reaches an engine route, with the key and body it needs', () => {
    const shown = [
      ...requests(terminalLines.map(line => line.text)),
      ...requests(workflowSteps.map(step => visibleText(step.command))),
    ]
    expect(shown.map(request => `${request.method} ${request.path}`)).toEqual([
      `PUT /v1/collections/${COLLECTION}`,
      `POST /v1/collections/${COLLECTION}/documents`,
      `POST /v1/collections/${COLLECTION}/search`,
      `PUT /v1/collections/${COLLECTION}`,
      `POST /v1/collections/${COLLECTION}/documents`,
      'PUT /v1/aliases/live',
    ])
    for (const request of shown) {
      const op = operationFor(request)
      expect({ request: `${request.method} ${request.path}`, route: Boolean(op) }).toEqual({ request: `${request.method} ${request.path}`, route: true })
      if (op?.contentType && request.headers.length)
        expect(request.headers).toContain(`Content-Type: ${op.contentType}`)
      if (request.body) {
        const fields = Object.keys(JSON.parse(request.body))
        expect(fields.filter(field => !Object.keys(op!.example.body as object).includes(field))).toEqual([])
      }
    }
    // The terminal writes with the admin key and searches with the search-only one.
    const terminal = requests(terminalLines.map(line => line.text))
    expect(terminal.map(request => request.headers.find(header => header.startsWith('Authorization'))))
      .toEqual(['Authorization: Bearer $ADMIN_KEY', 'Authorization: Bearer $ADMIN_KEY', 'Authorization: Bearer $SEARCH_KEY'])
    expect(terminal.map(request => operationFor(request)!.action)).toEqual(['collections:write', 'documents:write', 'search'])
    expect(terminalLines[0]!.text).toBe(`# SHQ=${POOL}/v1`)
    expect(read('resources/data/quickstart.ts')).toContain(`${POOL}/v1/collections/products`)
  })

  test('the keys, the web component and the code panels are the ones SearchHQ ships', () => {
    const keys = read('app/Support/apiKeys.ts')
    expect(keys).toContain('**Admin** keys (`searchhq_sk_`)')
    expect(keys).toContain('**Search-only** keys (`searchhq_pk_`) can only search')
    expect(read('resources/components/elements/search-box.stx')).toContain('"tag": "searchhq-search-box"')
    const readme = read('resources/components/elements/README.md')
    for (const attribute of ['endpoint', 'collection', 'api-key'])
      expect(readme).toContain(`| \`${attribute}\` | both |`)
    expect(readme).toContain(`endpoint="${POOL}"`)
    // The Typesense tab is the request console's own sample, line for line.
    expect(explorerTabs.find(tab => tab.id === 'compatible')!.lines.map(line => line.text)).toEqual(heroSamples.typesense.request.split('\n'))
    // The hybrid request is the hybrid search page's example, sent with a search-only key.
    const hybrid = features.find(feature => feature.slug === 'hybrid-search')!.example!.code
    const vectors = explorerTabs.find(tab => tab.id === 'vectors')!.lines.map(line => line.text)
    expect(vectors[0]).toBe(`$ curl ${POOL}/indexes/articles/search \\`)
    expect(operationFor(requests(vectors)[0]!)?.action).toBe('search')
    for (const part of ['"q": "how do I reset my password"', '"vector": [0.12, -0.03, 0.88]', '"hybrid": { "embedder": "default", "semanticRatio": 0.5 }'])
      expect({ part, shown: vectors.some(line => line.includes(part)), documented: hybrid.includes(part) }).toEqual({ part, shown: true, documented: true })
  })

  test('every figure comes from the recorded run, written as /benchmarks writes it', () => {
    const run = (name: string) => mapshqRun.engines.find(engine => engine.engine === name)!
    expect(benchmarkEngines).toEqual(['zig-search', 'Typesense', 'Meilisearch'].map(name => ({
      engine: run(name).engine,
      version: run(name).version,
      typical: milliseconds(run(name).queries.find(query => query.id === 'one_letter_last')!.p50Ms),
      peakMemory: fileSize(run(name).peakRssBytes),
    })))
    const rows = explorerTabs.find(tab => tab.id === 'benchmarks')!.lines.map(line => line.text)
    expect(rows).toEqual(benchmarkEngines.map(item => `${item.engine}v${item.version}${item.typical}${item.peakMemory}`))
    const search = explorerTabs.find(tab => tab.id === 'search')!.lines.map(line => line.text)
    const own = mapshqRun.engines[0]
    for (const [index, id] of ['one_letter_last', 'typo_1', 'two_letter', 'filtered', 'geo_radius'].entries()) {
      const query = own.queries.find(item => item.id === id)!
      expect(search[index]).toContain(`${searchKinds.find(kind => kind.id === id)!.example}${query.found.toLocaleString('en-US')} found${milliseconds(query.p50Ms)}`)
    }
  })

  test('no place to run it claims more than the feature pages do', () => {
    const status = (title: string) => platformTargets.find(target => target.title === title)!.status
    expect(features.find(feature => feature.slug === 'dedicated-clusters')!.availability?.ready).toBe(false)
    expect(status('Your own cloud')).toBe('Coming soon')
    expect(status('Inside Bun')).toBe('Available')
    expect(JSON.stringify(platformTargets)).not.toMatch(/we provision|SearchHQ creates/i)
    expect(collectionFields.find(field => field.label === 'Typos')!.value).toBe('Up to 2 a word')
    expect(features.find(feature => feature.slug === 'typo-tolerance')!.points).toContain('One or two typos tolerated per word.')
  })
})

describe('the CSS-only controls', () => {
  test('explorer tabs match the ids the stylesheet styles', () => {
    expect(explorerTabs.map(tab => tab.id)).toEqual([...HOME_TAB_IDS])
    for (const id of HOME_TAB_IDS)
      expect(CSS).toContain(`#it-${id}:checked ~ .tabs-ui .tab-panel[data-tab="${id}"]`)
  })

  test('workflow steps match the ids the stylesheet styles', () => {
    expect(workflowSteps.map(step => step.id)).toEqual([...HOME_STEP_IDS])
    expect(workflowSteps.map(step => step.num)).toEqual(['01', '02', '03', '04', '05', '06'])
    for (const id of HOME_STEP_IDS)
      expect(CSS).toContain(`#wf-${id}:checked ~ .wf-grid .wf-out[data-step="${id}"]`)
  })

  test('the markup renders the radios before the UI they drive, and checks the first of each', () => {
    expect(PAGE.indexOf('id="it-{{ tab.id }}"')).toBeLessThan(PAGE.indexOf('<div class="tabs-ui">'))
    expect(PAGE.indexOf('id="wf-{{ step.id }}"')).toBeLessThan(PAGE.indexOf('<div class="wf-grid">'))
    expect(PAGE.indexOf('id="hero-pause"')).toBeLessThan(PAGE.indexOf('hero-desktop-card'))
    expect(PAGE).toContain(`@if(tab.id === '${HOME_TAB_IDS[0]}')`)
    expect(PAGE).toContain(`@if(step.id === '${HOME_STEP_IDS[0]}')`)
  })

  test('Play/Pause pauses both the desktop and the phone pane', () => {
    expect(CSS).toMatch(/\.hero-pause-input:checked ~ \.hero-backdrop \*[^{]*\{[^}]*animation-play-state:\s*paused/)
    expect(PAGE).toContain('class="bento-pane hero-backdrop hero-desktop-card"')
    expect(PAGE).toContain('class="bento-pane hero-backdrop hero-phone-card"')
  })

  test('reduced motion shows every line finished and hides the pause control', () => {
    const block = CSS.slice(CSS.indexOf('@media (prefers-reduced-motion: reduce)', HOME_START))
    expect(block).toMatch(/\.typed \{\s*animation: none;/)
    expect(block).toContain('.hero-pause-btn { display: none; }')
    expect(block).toContain('.phone-key { animation: none; }')
    expect(block).toContain('.live-pulse { animation: none; }')
  })

  test('a typed line rests on its finished state, not on the animation fill', () => {
    const start = CSS.indexOf('  .typed {', HOME_START)
    const rule = CSS.slice(start, CSS.indexOf('}', start))
    expect(rule).not.toContain('clip-path: inset(0 100%')
    expect(rule).toContain('backwards')
    expect(rule).not.toMatch(/\bboth\b|\bforwards\b/)
  })

  test('every rule is scoped to the page that renders the bento', () => {
    const home = read('resources/data/home-css.ts')
    expect(home).toContain('export const HOME = \'html:has(.home-bento)\'')
    const body = CSS.slice(CSS.indexOf('@keyframes home-term-type'))
    // Outside the keyframes, every top-level block opens on the HOME scope or a media query around it.
    const tops = [...body.matchAll(/^(\S[^\n{]*)\{/gm)].map(m => m[1]!.trim()).filter(sel => !sel.startsWith('@keyframes') && !/^(?:from|to|\d)/.test(sel))
    expect(tops.length).toBeGreaterThan(0)
    expect(tops.filter(sel => !sel.startsWith('html:has(.home-bento)') && !sel.startsWith('@media'))).toEqual([])
    expect(PAGE).toContain('<div class="home-bento">')
  })

  test('the floating header overrides the header\'s utility classes, which sit outside the layers', () => {
    expect(read('resources/components/SiteHeader.stx')).toContain('<header class="sticky top-0')
    expect(CSS).toMatch(/\.site-header \{\s*position: fixed !important;/)
    expect(CSS).toMatch(/\.site-header:focus-within \{\s*animation: none;/)
  })

  test('the canvas shows between the panes, over the body colour set outside the layers', () => {
    expect(read('resources/views/layouts/default.stx')).toContain('<body class="flex flex-col min-h-screen antialiased text-fg bg-page">')
    expect(CSS).toContain('body { background: var(--bento-canvas) !important; }')
  })

  test('the code panels scroll inside their card instead of wrapping', () => {
    expect(CSS).toMatch(/\.term-scroll \{ overflow-x: auto; \}/)
    expect(CSS).toMatch(/\.term-scroll > \.typed \{ white-space: pre; width: max-content;/)
    // A scrolling region has to be reachable from the keyboard.
    expect(PAGE).toContain('class="term-body term-scroll" tabindex="0" aria-label="{{ tab.panelTitle }}"')
    expect(explorerTabs.filter(tab => tab.scroll).map(tab => tab.id)).toEqual(['compatible', 'vectors'])
  })

  test('code reads as typed, without arrow ligatures', () => {
    expect(CSS).toMatch(/\.term-surface \*, \.hero-snippet, \.hero-snippet \*, \.wf-command, \.wf-command \* \{\s*font-variant-ligatures: none;\s*font-feature-settings: "calt" 0, "liga" 0;/)
  })
})

describe('first paint stays cheap and readable', () => {
  test('offscreen bands and the stacked hero panes skip rendering', () => {
    expect(CSS).toMatch(/#explore, #steps \{\s*content-visibility: auto;\s*contain-intrinsic-size: auto \d+px;/)
    expect(CSS).toMatch(/\.hero-desktop-card, \.hero-phone-card \{\s*content-visibility: auto;/)
    expect(PAGE).toContain('<section id="explore"')
    expect(PAGE).toContain('<section id="steps"')
  })

  test('no text animation fades, so a mid-animation contrast sample still passes', () => {
    for (const name of ['home-term-line', 'home-state-in', 'home-state-out', 'home-card-in']) {
      const start = CSS.indexOf(`@keyframes ${name} {`)
      expect(start).toBeGreaterThan(-1)
      const block = CSS.slice(start, CSS.indexOf('\n}', start))
      expect({ name, fades: block.includes('opacity') }).toEqual({ name, fades: false })
    }
  })

  test('the wallpaper is the app icon\'s navy, with a solid base color for contrast checks', () => {
    expect(read('public/favicon.svg')).toContain('fill="#002a66"')
    expect(CSS).toMatch(/\.hero-backdrop \{[^}]*linear-gradient[^}]*background-color: #002a66;/)
  })

  test('light is the default and dark follows the class the site\'s colour mode sets', () => {
    expect(CSS.indexOf('--bento-canvas: #e6e9f0')).toBeGreaterThan(-1)
    expect(read('config/ui.ts')).toContain('darkClass: \'dark\'')
    expect(CSS).toContain('html:has(.home-bento).dark {')
  })
})

describe('the page contract', () => {
  test('no client script of its own', () => {
    expect(PAGE).not.toContain('<script')
    expect(INDEX).not.toContain('<script client>')
  })

  test('keeps the title, description, canonical path and the app structured data', () => {
    expect(INDEX).toContain('const pageTitle = \'Fast on-disk search in your own cloud or ours\'')
    expect(INDEX).toContain('const canonicalPath = \'/\'')
    expect(INDEX).toContain('softwareApplication(\'SearchHQ\', pageDescription, \'https://searchhq.org\')')
    expect(PAGE).toContain('<h1 id="home-title"')
  })

  test('the FAQ is also structured data, from the same list', () => {
    expect(INDEX).toContain('faqPage(faqs.map(item => ({ question: item.q, answer: item.a })))')
    expect(PAGE).toContain('@foreach(faqs as item)')
    expect(faqs.length).toBeGreaterThan(3)
  })

  test('states the free allowance from the price catalog, and no price of its own', () => {
    expect(PAGE).toContain('{{ freeAllowance }} free.')
    expect(freeAllowance).toMatch(/^[\d,]+ documents and [\d,]+ searches a month$/)
    expect(PAGE).not.toMatch(/\$\d/)
  })

  test('every link on the page leads to a page that exists', () => {
    const slugs = new Set(FEATURE_SLUGS)
    const families = new Set(featureFamilies.map(family => family.id))
    const data = [...pillars.map(p => p.href), ...explorerTabs.map(t => t.href), ...platformTargets.map(t => t.href)]
    const literal = [...PAGE.matchAll(/href="(\/[^"{]*)"/g)].map(m => m[1]!)
    expect(literal).toEqual(expect.arrayContaining(['/register', '/demo', '/features', '/pricing', '/pricing#calculator', '/benchmarks', '/migrate']))
    for (const href of [...data, ...literal]) {
      const [path = '', anchor] = href.split('#')
      const ok = path === '/features' && anchor
        ? families.has(anchor as never)
        : path.startsWith('/features/')
          ? slugs.has(path.replace('/features/', ''))
          : path.startsWith('/docs/')
            ? docPages.some(doc => `/docs/${doc.slug}` === path)
            : viewFor(path) !== null
      expect({ href, exists: ok }).toEqual({ href, exists: true })
    }
    expect(read('resources/views/pricing.stx')).toContain('id="calculator"')
    expect(PAGE).toContain('href="/compare/{{ rival.id }}"')
    expect(ENGINE_IDS.length).toBeGreaterThan(1)
  })

  test('every feature family is one click away', () => {
    expect(pillars.filter(pillar => pillar.href.startsWith('/features#')).map(pillar => pillar.href)).toEqual(featureFamilies.map(family => `/features#${family.id}`))
  })

  test('no em or en dashes in the homepage, its data, its stylesheet or this file', () => {
    for (const path of ['resources/views/index.stx', 'resources/data/home.ts', 'resources/data/highlight.ts', 'resources/data/home-css.ts', 'tests/unit/marketing-rex-layout.test.ts'])
      expect({ path, dash: DASHES.test(read(path)) }).toEqual({ path, dash: false })
    const copy = JSON.stringify([explorerTabs, workflowSteps, platformTargets, pillars, faqs])
    expect(DASHES.test(copy)).toBe(false)
  })
})

describe('icon CSS', () => {
  test('the hugeicons the page and its scene data use generate', async () => {
    const source = INDEX + read('resources/data/home.ts') + JSON.stringify(pillars)
    const icons = [...new Set([...source.matchAll(/i-hugeicons-[a-z0-9-]+/g)].map(m => m[0]))]
    expect(icons.length).toBeGreaterThan(10)
    const css = await generate(`<i class="${icons.join(' ')}"></i>`)
    expect(icons.filter(icon => !css.includes(icon))).toEqual([])
  })
})
