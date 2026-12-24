import { afterAll, afterEach, beforeAll, describe, expect, it } from 'bun:test'
import process from 'node:process'
import { featureTest } from '@stacksjs/testing'
import { refreshDatabase } from '@stacksjs/testing/database'
import { configurePoolRuntime, resetMemoryPool } from '../../app/Support/zigSearchPool'
import { ENGINE_BIN, startEngine } from '../fixtures/engine'

interface Demo {
  engine: string
  found: number
  facets: { category: Array<{ value: string, count: number }> }
  hits: Array<{ id: string, typos: number, document: Record<string, unknown> & { title: string, category: string } }>
}

async function demo(params: Record<string, string> = {}): Promise<Demo> {
  const res = await featureTest().get(`/api/demo/search?${new URLSearchParams(params)}`)
  expect(res.status).toBe(200)
  return (await res.json<{ data: Demo }>()).data
}

const total = (answer: Demo) => answer.facets.category.reduce((sum, { count }) => sum + count, 0)

describe.each(ENGINE_BIN ? ['in-process', 'zig-search'] : ['in-process'])('the public demo on %s', (engine) => {
  let stop = async () => {}

  beforeAll(async () => {
    await refreshDatabase()
    resetMemoryPool()
    if (engine === 'zig-search') {
      const node = await startEngine()
      stop = node.stop
      configurePoolRuntime(node)
    }
  }, 60_000)

  afterAll(async () => {
    configurePoolRuntime(null)
    await stop()
  })

  it('says which engine answered and starts with every document, the most important first', async () => {
    const all = await demo()
    expect(all.engine).toBe(engine)
    expect(all.found).toBe(16)
    expect(all.hits[0]!.document.title).toBe('Rue de Rivoli, Paris')
    expect(all.hits[0]!.document).not.toHaveProperty('keywords')
  })

  it('finds an unfinished word, a typo and another form of a word', async () => {
    expect((await demo({ q: 'hopeman c' })).hits.map(hit => hit.document.title).sort()).toEqual(['Hopeman Close, Elgin', 'Hopeman Crescent, Elgin'])
    const typo = await demo({ q: 'typesnse' })
    expect(typo.hits[0]).toMatchObject({ typos: 1, document: { title: 'Typesense-Compatible API Layer' } })
    expect((await demo({ q: 'connections' })).hits[0]!.document.title).toContain('Raft')
    expect((await demo({ q: 'connections', stem: 'none', typos: '0' })).found).toBe(0)
  })

  it('filters by category and still counts the others', async () => {
    const all = await demo()
    const engines = await demo({ category: 'engine' })
    expect(engines.hits.every(hit => hit.document.category === 'engine')).toBe(true)
    expect(engines.found).toBeLessThan(all.found)
    expect(total(engines)).toBe(total(all))
    expect((await demo({ category: 'nope OR 1' })).found).toBe(all.found)
  })
})

describe('the public demo with no engine in production', () => {
  const APP_ENV = process.env.APP_ENV
  afterEach(() => {
    process.env.APP_ENV = APP_ENV
  })

  it('still answers, and says it is not the search engine', async () => {
    process.env.APP_ENV = 'production'
    expect((await demo({ q: 'raft' })).engine).toBe('in-process')
  })
})
