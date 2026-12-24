import { afterEach, describe, expect, it } from 'bun:test'
import { copyLabel, copyText } from '../../resources/functions/copyText'
import { demoSession, hitCount, typoBadge } from '../../resources/functions/demoSearch'
import { searchCurl, shellQuote } from '../../resources/functions/searchCurl'

const realFetch = globalThis.fetch
const realClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard')

afterEach(() => {
  globalThis.fetch = realFetch
  if (realClipboard)
    Object.defineProperty(navigator, 'clipboard', realClipboard)
  else
    delete (navigator as { clipboard?: unknown }).clipboard
})

describe('copy buttons', () => {
  const clipboard = (writeText: (text: string) => Promise<void>) => Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })

  it('says when the browser refused to copy', async () => {
    const shown: string[] = []
    clipboard(async () => {})
    await copyText('a', state => shown.push(state))
    clipboard(async () => { throw new Error('denied') })
    await copyText('a', state => shown.push(state))
    expect(shown).toEqual(['copied', 'failed'])
    expect(copyLabel('idle', 'Copy HTML')).toBe('Copy HTML')
    expect(copyLabel('failed')).toContain('failed')
  })
})

describe('the demo search session', () => {
  const answer = { engine: 'zig-search', stem: 'en', typos: 1, found: 0, took_ms: 1, facets: { category: [] }, hits: [] }
  const settle = (ms = 120) => Bun.sleep(ms)

  it('sends one request for a burst of typing and answers only the newest', async () => {
    const asked: string[] = []
    globalThis.fetch = (async (url: string) => {
      const q = new URL(url, 'http://localhost').searchParams.get('q')!
      asked.push(q)
      await Bun.sleep(q === 'slow' ? 60 : 1)
      return Response.json({ data: { ...answer, query: q } })
    }) as unknown as typeof fetch
    const answers: unknown[] = []
    const session = demoSession({ onAnswer: next => answers.push((next as unknown as { query: string }).query), onError: () => answers.push('error') })
    for (const q of ['r', 'ra', 'raft'])
      session.search({ q, stem: true, typos: 1 }, 'typing')
    await settle()
    expect(asked).toEqual(['raft'])
    session.search({ q: 'slow', stem: true, typos: 1 })
    await settle(20)
    session.search({ q: 'fast', stem: true, typos: 1 })
    await settle()
    expect(answers).toEqual(['raft', 'fast'])
  })

  it('reports a failure instead of an empty answer, and nothing once cancelled', async () => {
    let failures = 0
    const session = demoSession({ onAnswer: () => {}, onError: () => failures++ })
    for (const response of [() => new Response('no', { status: 502 }), () => Response.json({ data: {} }), () => { throw new Error('offline') }]) {
      globalThis.fetch = (async () => response()) as unknown as typeof fetch
      session.search({ q: 'raft', stem: true, typos: 1 })
      await settle(20)
    }
    expect(failures).toBe(3)
    session.search({ q: 'raft', stem: true, typos: 1 })
    session.cancel()
    await settle(20)
    expect(failures).toBe(3)
  })

  it('counts in words', () => {
    expect([hitCount(0), hitCount(1), hitCount(2)]).toEqual(['0 results', '1 result', '2 results'])
    const hit = { id: '1', document: { id: '1', title: '', subtitle: '', category: '', tags: [] } }
    expect([typoBadge({ ...hit, typos: 0 }), typoBadge({ ...hit, typos: 1 }), typoBadge({ ...hit, typos: 2 })]).toEqual(['', '1 typo corrected', '2 typos corrected'])
  })
})

describe('generated curl commands', () => {
  it('reach the shell as they were typed', () => {
    const tricky = `it's $HOME "quoted" \`id\``
    const echoed = Bun.spawnSync(['sh', '-c', `printf %s ${shellQuote(tricky)}`]).stdout.toString()
    expect(echoed).toBe(tricky)

    const native = searchCurl({ api: 'native', collection: 'my docs', request: { q: tricky } })
    const args = Bun.spawnSync(['sh', '-c', native.replace(/^curl/, `printf '%s\\n'`)]).stdout.toString()
    expect(args).toContain('/v1/collections/my%20docs/search')
    expect(args).toContain(JSON.stringify(tricky))
    expect(searchCurl({ api: 'typesense', collection: 'docs', request: { q: 'a&b' } })).toContain('/collections/docs/documents/search?q=a%26b')
    expect(searchCurl({ api: 'meilisearch', collection: 'docs', request: { q: 'a' } })).toContain('/indexes/docs/search')
  })
})
