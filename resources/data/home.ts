/**
 * Scene data for the homepage's cinema-bento layout.
 *
 * The view stays a template: every animated line, tab, step and pillar is
 * declared here as plain data, highlighted on the server, and timed on one
 * millisecond clock so the desktop window and the phone tell one story in
 * lockstep. The CSS reads three custom properties per line (`--delay`,
 * `--chars`, `--dur`) and does the rest; nothing here runs in the browser.
 *
 * Honesty notes, because this is marketing copy:
 * - Every request in the terminal is a route of resources/data/engineApi.ts,
 *   sent to the shared pool's host the quickstart uses. The native API makes
 *   a collection with `PUT /v1/collections/{collection}`, stores NDJSON with
 *   `POST .../documents` and answers `{ put, failed, ... }`, and searches with
 *   `POST .../search`, answering `{ found, partial, hits }`.
 * - A project starts with no keys. Admin keys (`searchhq_sk_`) do everything
 *   in their project and search-only keys (`searchhq_pk_`) can only search
 *   (app/Support/apiKeys.ts). Both are made on the dashboard's API keys page.
 * - The hits are what the engine answers for these three documents:
 *   tests/unit/marketing-rex-layout.test.ts runs the same search on the
 *   in-process engine. "runing" is one typo from "running".
 * - The phone is a store's own page in a phone browser, with the
 *   `<searchhq-search-box>` web component. `your-store.example` is a reserved
 *   example name, not a customer.
 * - Every measurement is read from the recorded run in resources/data/benchmarks.ts
 *   and written the way /benchmarks writes it.
 */
import type { RowLine } from './highlight'
import { fileSize, milliseconds } from '../functions/measurements'
import { mapshqRun, searchKinds } from './benchmarks'
import { engines } from './engines'
import { featureFamilies, features } from './features'
import { heroSamples } from './heroSamples'
import { escapeHtml, highlightCli, highlightJson, highlightPrompt, highlightRow, highlightTs, visibleText } from './highlight'
import { catalog, providerList } from './pricing'

/** Left-pane and right-pane character budgets, so nothing clips at 1440px or 390px. */
export const LEFT_BUDGET = 44
export const RIGHT_BUDGET = 28

/** One line of a panel, already highlighted, with its place on the clock. */
export interface TimedLine {
  html: string
  text: string
  kind: string
  delayMs: number
  chars: number
  durMs: number
  /** The three custom properties the CSS animates from, as an inline style value. */
  style: string
}

/** Typing speed: about 18ms a character, never faster than 260ms or slower than 900ms. */
export function typingDuration(chars: number): number {
  return Math.min(900, Math.max(260, chars * 18))
}

export function timed(html: string, delayMs: number, kind = 'line'): TimedLine {
  const text = visibleText(html)
  const chars = Math.max(1, text.length)
  const durMs = typingDuration(chars)
  return { html, text, kind, delayMs, chars, durMs, style: `--delay:${delayMs}ms;--chars:${chars};--dur:${durMs}ms` }
}

/** A value that appears at `inMs` and, unless it is the last one, leaves at `outMs`. */
export interface TimedState {
  label: string
  inMs: number
  outMs: number | null
  final: boolean
  style: string
}

export function states(list: Array<[string, number]>): TimedState[] {
  return list.map(([label, inMs], index) => {
    const next = list[index + 1]
    const outMs = next ? next[1] : null
    return { label, inMs, outMs, final: !next, style: `--in:${inMs}ms;--out:${outMs ?? 0}ms` }
  })
}

/** The colour a collection's badge carries: empty, then holding documents. */
export type StatusTone = 'empty' | 'ready'

export function statusTone(label: string): StatusTone {
  return /^\d/.test(label) ? 'ready' : 'empty'
}

/** States for a badge, each carrying the tone it is drawn in. */
export function statusStates(list: Array<[string, number]>): Array<TimedState & { tone: StatusTone }> {
  return states(list).map(state => ({ ...state, tone: statusTone(state.label) }))
}

/** The free plan's allowance, as the pricing page states it. */
const freeTier = catalog.tiers[0]!
export const freeAllowance = `${freeTier.maxDocuments.toLocaleString('en-US')} documents and ${freeTier.includedSearches.toLocaleString('en-US')} searches a month`

// Hero: one collection, from an empty project to a search box that forgives a typo

/** The shared pool's host, as the quickstart and the web component use it. */
export const POOL = 'https://pool.searchhq.org'
export const COLLECTION = 'products'

/** The documents the terminal stores, the lines of products.jsonl. */
export const storyDocuments = [
  { id: '1', title: 'Trail running shoes' },
  { id: '2', title: 'Road running shoes' },
  { id: '3', title: 'Running socks' },
]

/** What the terminal searches for, and what the phone types, still unfinished. */
export const storyQuery = 'runing shoes'
export const phoneQuery = 'runing sh'

/** The engine's answer to both, best first. */
export const storyHits = ['Trail running shoes', 'Road running shoes']

/** The beats of the story, on one clock. */
export const BEATS = {
  create: 650,
  created: 2850,
  import: 3000,
  stored: 6000,
  key: 6600,
  search: 6900,
  found: 9050,
  box: 9400,
  hits: 10000,
} as const

/** Desktop left pane: the terminal a developer works in. */
type TermKind = 'com' | 'cmd' | 'cont' | 'json'

function termLine(kind: TermKind, text: string): string {
  if (kind === 'com')
    return `<span class="tok-com">${escapeHtml(text)}</span>`
  if (kind === 'cmd')
    return highlightPrompt(text)
  if (kind === 'cont')
    return highlightCli(text)
  return highlightJson(text)
}

const TERMINAL: Array<[TermKind, string, number]> = [
  ['com', `# SHQ=${POOL}/v1`, 0],
  ['cmd', `curl -X PUT $SHQ/collections/${COLLECTION} \\`, BEATS.create],
  ['cont', '  -H "Authorization: Bearer $ADMIN_KEY" \\', 1400],
  ['cont', '  --json \'{"fields":["title"]}\'', 2200],
  ['cmd', `curl $SHQ/collections/${COLLECTION}/documents \\`, BEATS.import],
  ['cont', '  -H "Authorization: Bearer $ADMIN_KEY" \\', 3800],
  ['cont', '  -H "Content-Type: application/x-ndjson" \\', 4560],
  ['cont', `  --data-binary @${COLLECTION}.jsonl`, 5360],
  ['json', `{"put":${storyDocuments.length},"failed":0,...}`, BEATS.stored],
  ['cmd', `curl $SHQ/collections/${COLLECTION}/search \\`, BEATS.search],
  ['cont', '  -H "Authorization: Bearer $SEARCH_KEY" \\', 7650],
  ['cont', `  --json '{"q":"${storyQuery}"}'`, 8430],
  ['json', `{"found":${storyHits.length},"partial":false,"hits":[...]}`, BEATS.found],
]

export const terminalLines: TimedLine[] = TERMINAL.map(([kind, text, delay]) => timed(termLine(kind, text), delay, `term-line term-line--${kind}`))

/** The figures under the terminal, each stepping on the same clock. */
export const terminalStats = [
  { label: 'Collections', states: states([['0', 0], ['1', BEATS.created]]) },
  { label: 'Documents', states: states([['0', 0], [String(storyDocuments.length), BEATS.stored]]) },
  { label: 'Keys', states: states([['1', 0], ['2', BEATS.key]]) },
]

/** Desktop right pane: the collection, filling in as the requests land. */
export const collectionStatus = statusStates([
  ['Empty', BEATS.created],
  [`${storyDocuments.length} documents`, BEATS.stored + 150],
])

/** The fields that are set when the collection is made. */
export const collectionFields = [
  { label: 'Text fields', value: 'title' },
  { label: 'Plan', value: `${freeTier.name}, shared pool` },
  { label: 'Typos', value: 'Up to 2 a word' },
]

/** The search-only key field: empty until it is made on the API keys page. */
export const searchKeyStates = states([['None yet', 0], ['searchhq_pk_…', BEATS.key]])

/** What happened to the collection, one request a line, cut to the right-pane budget. */
const ACTIVITY: Array<[string, string, number]> = [
  ['PUT', `Created ${COLLECTION}`, BEATS.created + 150],
  ['POST', `Stored ${storyDocuments.length} documents`, BEATS.stored + 300],
  ['KEY', 'Search-only key made', BEATS.key + 150],
  ['POST', `Searched, ${storyHits.length} hits`, BEATS.found + 300],
]

export const collectionActivity: TimedLine[] = ACTIVITY.map(([kind, text, delay]) => {
  const line = timed(`<span class="activity-kind">${kind}</span><span class="activity-text">${escapeHtml(text)}</span>`, delay, 'activity-line')
  return { ...line, text: `${kind} ${text}` }
})

/** The search box on the desktop, typing the query and listing the hits. */
export const boxQuery = timed(escapeHtml(storyQuery), BEATS.box, 'box-query')
export const boxHits: TimedLine[] = storyHits.map((title, index) => timed(escapeHtml(title), BEATS.hits + index * 160, 'box-hit'))
export const boxNote = timed('runing matched running', BEATS.hits + 500, 'box-note')

/** Phone: the store's search page in a phone browser, on the same clock. */
export const phoneUrl = 'your-store.example'
export const phoneTyped = timed(escapeHtml(phoneQuery), BEATS.box, 'phone-query')
export const phoneHits: TimedLine[] = storyHits.map((title, index) => timed(escapeHtml(title), BEATS.hits + 120 + index * 160, 'phone-hit-title'))

export const phoneKey: TimedLine[] = [
  timed('Safe to publish in a browser', BEATS.hits + 600, 'phone-key-title'),
  timed('It can only search.', BEATS.hits + 850, 'phone-key-body'),
]

/** When the key card slides in, as the inline style the CSS reads. */
export const phoneKeyStyle = `--in:${BEATS.hits + 600}ms`

/** The command under the hero CTAs: the open-source engine, from the quickstart. */
export const heroSnippet = 'git clone https://github.com/zig-utils/zig-search'
export const heroSnippetHtml = highlightCli(heroSnippet)
export const engineRepository = 'https://github.com/zig-utils/zig-search'

/** What SearchHQ works with today. */
export const platforms = [
  { icon: 'i-hugeicons-api', label: 'Native HTTP API' },
  { icon: 'i-hugeicons-exchange-01', label: 'Typesense and Meilisearch clients' },
  { icon: 'i-hugeicons-browser', label: 'Web components for any site' },
  { icon: 'i-hugeicons-package', label: 'Bun, with the engine in process' },
  { icon: 'i-hugeicons-cloud', label: 'The shared pool or your own cloud' },
]

// Band: the explorer

function rows(list: Array<[RowLine, number]>): TimedLine[] {
  return list.map(([line, delay]) => timed(highlightRow(line), delay, `row row--${line.tone}`))
}

const row = (lead: string, target: string, result: string, tail: string, tone: RowLine['tone']): RowLine => ({ lead, target, result, tail, tone })

/** Line-by-line code for the tabs that are a script, not a list. */
function code(list: Array<['cli' | 'cont' | 'json' | 'ts', string]>): TimedLine[] {
  return list.map(([lang, line], index) => {
    const html = lang === 'cli' ? highlightPrompt(line) : lang === 'cont' ? highlightCli(line) : lang === 'json' ? highlightJson(line) : highlightTs(line)
    return timed(html, 120 + index * 140, `code code--${lang}`)
  })
}

/** zig-search on its own API in the recorded run, and the two engines beside it. */
const measured = mapshqRun.engines[0]
const measuredDocuments = `${(mapshqRun.dataset.documents / 1_000_000).toFixed(1)} million`
const queryOf = (id: string) => measured.queries.find(query => query.id === id)!
const kindOf = (id: string) => searchKinds.find(kind => kind.id === id)!

/** The searches the Search tab shows, from the recorded run. */
const RECORDED: Array<[string, string]> = [
  ['PREFIX', 'one_letter_last'],
  ['TYPOS', 'typo_1'],
  ['LETTERS', 'two_letter'],
  ['FILTER', 'filtered'],
  ['GEO', 'geo_radius'],
]

/** The three engines, each on its own API: what /benchmarks puts side by side. */
export const benchmarkEngines = ['zig-search', 'Typesense', 'Meilisearch'].map((name) => {
  const run = mapshqRun.engines.find(engine => engine.engine === name)!
  return {
    engine: run.engine,
    version: run.version,
    typical: milliseconds(run.queries.find(query => query.id === 'one_letter_last')!.p50Ms),
    peakMemory: fileSize(run.peakRssBytes),
  }
})

export interface ExplorerTab {
  id: string
  label: string
  icon: string
  title: string
  lead: string
  points: string[]
  panelTitle: string
  /** A script scrolls sideways on a narrow screen; a list keeps its columns. */
  scroll: boolean
  lines: TimedLine[]
  href: string
}

export const explorerTabs: ExplorerTab[] = [
  {
    id: 'search',
    label: 'Search',
    icon: 'i-hugeicons-search-01',
    title: 'Typos, prefixes and filters, from the first letter.',
    lead: 'A misspelled query still finds what the person meant, and search-as-you-type answers short prefixes from lists made when the index is built.',
    points: ['One or two typos forgiven per word', 'Filters, facets, sorting and geo search', 'Exact matches rank above corrected ones'],
    panelTitle: `Recorded run, ${measuredDocuments} streets`,
    scroll: false,
    lines: rows(RECORDED.map(([lead, id], index) => {
      const query = queryOf(id)
      return [row(lead, kindOf(id).example, `${query.found.toLocaleString('en-US')} found`, milliseconds(query.p50Ms), index === 0 ? 'accent' : 'info'), 120 + index * 140]
    })),
    href: '/features/typo-tolerance',
  },
  {
    id: 'compatible',
    label: 'Typesense and Meilisearch',
    icon: 'i-hugeicons-exchange-01',
    title: 'Keep the client library you already ship.',
    lead: 'The engine answers the Typesense and Meilisearch APIs beside its own. Point your client at your SearchHQ host and key, and your queries keep working.',
    points: ['Collections, JSONL import, aliases and scoped keys', 'Indexes, all 15 settings endpoints and tenant tokens', 'A native API for hybrid search and namespaces'],
    panelTitle: 'Your Typesense client',
    scroll: true,
    lines: code(heroSamples.typesense.request.split('\n').map(line => ['ts', line] as ['ts', string])),
    href: '/features/typesense-api',
  },
  {
    id: 'disk',
    label: 'On disk',
    icon: 'i-hugeicons-hard-drive',
    title: 'Stop paying double RAM just to reindex.',
    lead: 'An in-memory engine needs memory for the whole index, and for a second copy while you rebuild it beside the live one. zig-search reads memory-mapped segments from NVMe through the OS page cache.',
    points: ['An index can be larger than memory', 'A restart does not rebuild the index', 'Build beside the live index, then move an alias'],
    panelTitle: 'A collection on disk',
    scroll: false,
    lines: rows([
      [row('SEGMENT', 'seg-01.zseg', 'on disk', 'FST', 'info'), 120],
      [row('SEGMENT', 'seg-02.zseg', 'on disk', 'Roaring', 'info'), 260],
      [row('WAL', 'wal.log', 'crash-safe', '', 'ok'), 400],
      [row('CACHE', 'OS page cache', 'hot blocks', '', 'muted'), 540],
      [row('ALIAS', 'live to products_v2', 'moved', '', 'accent'), 680],
    ]),
    href: '/features/on-disk-indexes',
  },
  {
    id: 'vectors',
    label: 'Vectors',
    icon: 'i-hugeicons-ai-brain-01',
    title: 'Meaning and words in one ranked list.',
    lead: 'Store an embedding with each document and search for its nearest neighbours. Hybrid search runs keyword and vector search together and merges the two rankings.',
    points: ['Any text filter works on a vector query', 'One request returns one list from both kinds of match', 'You send the vectors; the engine does not create embeddings'],
    panelTitle: 'Hybrid search, Meilisearch API',
    scroll: true,
    lines: code([
      ['cli', `curl ${POOL}/indexes/articles/search \\`],
      ['cont', '  -H "Authorization: Bearer $SEARCH_KEY" \\'],
      ['cont', '  --json \'{'],
      ['json', '    "q": "how do I reset my password",'],
      ['json', '    "vector": [0.12, -0.03, 0.88],'],
      ['json', '    "hybrid": { "embedder": "default", "semanticRatio": 0.5 }'],
      ['json', '  }\''],
    ]),
    href: '/features/hybrid-search',
  },
  {
    id: 'benchmarks',
    label: 'Benchmarks',
    icon: 'i-hugeicons-chart-increase',
    title: 'Measured beside Typesense and Meilisearch.',
    lead: `The same ${measuredDocuments} streets from a MapsHQ release, the same searches and the same ${mapshqRun.machine.cpuCount} vCPU server for all three engines, with no result cache.`,
    points: ['A rare word and a letter, typical time', 'The most memory each server held', 'Every search and command on the benchmarks page'],
    panelTitle: `"${kindOf('one_letter_last').example}", typical time and peak memory`,
    scroll: false,
    lines: rows(benchmarkEngines.map((run, index) => [row(run.engine, `v${run.version}`, run.typical, run.peakMemory, index === 0 ? 'ok' : 'muted'), 120 + index * 140])),
    href: '/benchmarks',
  },
]

// Band: where it runs

const dedicated = features.find(feature => feature.slug === 'dedicated-clusters')!
const embedded = features.find(feature => feature.slug === 'embedded')!

export const platformTargets = [
  { icon: 'i-hugeicons-cloud', title: 'Shared pool', status: 'Available', text: `Your project gets its own namespace the moment you sign up, with ${freeAllowance} free.`, href: '/features/shared-pool' },
  { icon: 'i-hugeicons-server-stack-01', title: 'Your own cloud', status: dedicated.availability?.ready === false ? 'Coming soon' : 'Available', text: `SearchHQ plans a cluster for your ${providerList()} account, and you run the plan.`, href: '/features/dedicated-clusters' },
  { icon: 'i-hugeicons-hard-drive', title: 'Your own servers', status: 'Open source', text: 'Build zig-search, the MIT engine underneath, and serve it on machines you already run.', href: '/docs/pantry-and-cli' },
  { icon: 'i-hugeicons-package', title: 'Inside Bun', status: embedded.availability?.ready === false ? 'Coming soon' : 'Available', text: 'The same engine as a library in your own process, with no server at all.', href: '/features/embedded' },
]

// Band: six steps from sign-up to production

export interface WorkflowStep {
  id: string
  /** Two-digit position, shown beside the title. */
  num: string
  title: string
  text: string
  command: string
  paneTitle: string
  output: TimedLine[]
}

const WORKFLOW: Array<Omit<WorkflowStep, 'num'>> = [
  {
    id: 'signup',
    title: 'Sign up and make an admin key',
    text: `Your project gets its own namespace on the free shared pool at once. Make an admin key on the API keys page; the full key is shown once.`,
    command: highlightCli('-H "Authorization: Bearer $SEARCHHQ_ADMIN_KEY"'),
    paneTitle: 'Dashboard, API keys',
    output: rows([
      [row('PLAN', `${freeTier.name}, shared pool`, 'active', '', 'ok'), 120],
      [row('KEY', 'Admin, searchhq_sk_…', 'shown once', '', 'info'), 420],
      [row('LIMIT', `${freeTier.maxDocuments.toLocaleString('en-US')} documents`, 'free', '', 'muted'), 720],
    ]),
  },
  {
    id: 'collection',
    title: 'Create a collection',
    text: 'Name it and list the fields to search. Every text field is indexed word by word.',
    command: highlightCli(`curl -X PUT $SHQ/collections/${COLLECTION} --json '{"fields":["title"]}'`),
    paneTitle: `PUT /v1/collections/${COLLECTION}`,
    output: rows([
      [row('201', COLLECTION, 'created', '', 'ok'), 120],
      [row('FIELDS', 'title', 'text', '', 'info'), 420],
      [row('TYPOS', 'Up to 2 a word', 'on', '', 'muted'), 720],
    ]),
  },
  {
    id: 'import',
    title: 'Store your documents',
    text: 'Send newline-delimited JSON with the admin key. A document you write is searchable without a rebuild.',
    command: highlightCli(`curl $SHQ/collections/${COLLECTION}/documents --data-binary @${COLLECTION}.jsonl`),
    paneTitle: `${COLLECTION}.jsonl`,
    output: rows(storyDocuments.map((doc, index) => [row(doc.id, doc.title, 'stored', '', 'ok'), 120 + index * 300])),
  },
  {
    id: 'key',
    title: 'Make a search-only key',
    text: 'It can only search, so it is safe to publish in a browser. Give it an expiry, and rotate it with an overlap.',
    command: highlightCli('api-key="searchhq_pk_…"'),
    paneTitle: 'Dashboard, API keys',
    output: rows([
      [row('ADMIN', 'Your servers', 'every action', '', 'muted'), 120],
      [row('SEARCH', 'Browsers and apps', 'search only', '', 'ok'), 420],
      [row('SCOPED', 'One job, chosen collections', 'limited', '', 'info'), 720],
    ]),
  },
  {
    id: 'searchbox',
    title: 'Put search on the page',
    text: 'Two lines of HTML add a search field with results below it, in plain HTML or any framework.',
    command: highlightCli(`<searchhq-search-box endpoint="${POOL}" collection="${COLLECTION}" api-key="searchhq_pk_…">`),
    paneTitle: phoneUrl,
    output: rows([
      [row('QUERY', storyQuery, `${storyHits.length} hits`, '', 'info'), 120],
      ...storyHits.map((title, index): [RowLine, number] => [row(`HIT ${index + 1}`, title, '1 typo', '', 'ok'), 420 + index * 300]),
    ]),
  },
  {
    id: 'swap',
    title: 'Reindex without downtime',
    text: 'Build the next version beside the live one, then move its alias in one step. Move it back the same way if the new data is wrong.',
    command: highlightCli(`curl -X PUT $SHQ/aliases/live --json '{"collection":"${COLLECTION}_v2"}'`),
    paneTitle: 'PUT /v1/aliases/live',
    output: rows([
      [row('BUILD', `${COLLECTION}_v2`, 'beside live', '', 'info'), 120],
      [row('ALIAS', `live to ${COLLECTION}_v2`, 'moved', '', 'ok'), 420],
      [row('UNDO', `live to ${COLLECTION}`, 'one step', '', 'muted'), 720],
    ]),
  },
]

export const workflowSteps: WorkflowStep[] = WORKFLOW.map((step, index) => ({ ...step, num: String(index + 1).padStart(2, '0') }))

// Band: pillars, the five families of features and three things every project gets

const slugged = (slug: string) => features.find(feature => feature.slug === slug)!

export const pillars = [
  ...featureFamilies.map(family => ({ icon: family.icon, title: family.title, text: family.body, href: `/features#${family.id}` })),
  ...['api-keys', 'web-component', 'analytics'].map((slug) => {
    const feature = slugged(slug)
    return { icon: feature.icon, title: feature.name, text: feature.tagline, href: `/features/${feature.slug}` }
  }),
]

// Band: FAQ (also the FAQPage structured data) and the call to action

export const faqs = [
  {
    q: 'Do my search queries pass through SearchHQ servers?',
    a: 'On the shared pool, yes: the engine runs on our servers, and your app talks to it directly. On a dedicated cluster, no: the engine runs in your own cloud account, and your app and browsers talk to it there.',
  },
  {
    q: 'Can I really keep my Typesense or Meilisearch client library?',
    a: 'Yes. zig-search implements both wire protocols directly in the engine binary, including Typesense collections/aliases/scoped keys/stemming and Meilisearch indexes/all 15 settings/localizedAttributes/JWT tenant tokens.',
  },
  {
    q: 'Why does on-disk search cost so much less than in-memory search?',
    a: 'In-memory engines need enough memory for your entire index, and about twice that while a rebuilt copy lies beside the live one. zig-search writes immutable .zseg files to NVMe and reads hot blocks through the OS page cache, so indexes can outgrow RAM cleanly.',
  },
  {
    q: 'What happens if I cancel my SearchHQ subscription?',
    a: 'A dedicated cluster runs in your own cloud account, so its servers and data stay yours and keep running. On the shared pool you move to the Free plan at the end of the month; if you hold more than it allows, export your documents first. zig-search is MIT open source, so you can always run it yourself.',
  },
  {
    q: 'Does SearchHQ support stemming and replicas?',
    a: 'Yes. zig-search ships zero-allocation stemming for English (Porter2), French, German, Spanish, Portuguese, Italian and Dutch, and read replicas that receive finished index segments. Raft clusters of three or five nodes are experimental, and not yet for data you cannot rebuild.',
  },
]

/** The closing call to action, in the words resources/components/CallToAction.stx uses. */
export const ctaTitle = 'Start with search on the free pool'
export const ctaBody = `No credit card required. ${catalog.paidTiersEnabled
  ? `When you outgrow it, paid plans add more searches, and dedicated clusters in your own ${providerList()} account.`
  : `Paid plans with more searches, and dedicated clusters in your own ${providerList()} account, are coming.`}`

/** The engines SearchHQ has a comparison and a migration guide for. */
export const rivals = engines.map(engine => ({ id: engine.id, name: engine.name }))
