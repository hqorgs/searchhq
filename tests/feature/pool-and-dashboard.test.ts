import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { actingAs } from '@stacksjs/testing'
import { refreshDatabase } from '@stacksjs/testing/database'
import Project from '../../app/Models/Project'
import { configurePoolRuntime, resetMemoryPool } from '../../app/Support/zigSearchPool'
import { owner } from '../fixtures/accounts'

let alice: any
let bob: any
let projectUuid: string

describe('S2 shared pool & S4 search dashboard APIs', () => {
  beforeAll(async () => {
    resetMemoryPool()
    configurePoolRuntime(null)
    await refreshDatabase()
    const a = await owner('PoolAlice')
    const b = await owner('PoolBob')
    alice = a.user
    bob = b.user

    const created = await actingAs(alice).post('/api/projects', { name: 'Storefront' })
    expect(created.status).toBe(201)
    const body = await created.json<{ data: { uuid: string }, pool: { namespace: string, tier: string, status: string } }>()
    projectUuid = body.data.uuid
    expect(body.pool.namespace).toContain('storefront')
    expect(body.pool.tier).toBe('free')
    expect(body.pool.status).toBe('provisioned')
  }, 60_000)

  it('returns pool quotas and live usage counters for a project, hidden from other teams', async () => {
    const res = await actingAs(alice).get(`/api/projects/${projectUuid}/pool`)
    expect(res.status).toBe(200)
    const { data } = await res.json<any>()
    expect(data.tier).toBe('free')
    // The internal engine address is never shown to a team.
    expect(data).not.toHaveProperty('endpoint')
    expect(data.mode).toBe('in-process')
    expect(data.quotas.maxCollections).toBeGreaterThan(0)
    expect(data.quotas.maxDocuments).toBeGreaterThan(0)
    expect(data.quotas.searchesPerSecond).toBeGreaterThan(0)

    const other = await actingAs(bob).get(`/api/projects/${projectUuid}/pool`)
    expect(other.status).toBe(404)
  })

  it('manages collections, documents, lexical/hybrid search, synonyms, curations and analytics', async () => {
    // 1. Create collection
    const col = await actingAs(alice).post(`/api/projects/${projectUuid}/collections`, {
      name: 'products',
      fields: ['title', 'description'],
      columns: [{ name: 'category', type: 'keyword' }, { name: 'price', type: 'float' }],
      vectors: [{ name: 'embedding', dims: 4, metric: 'cosine', quantization: 'int8' }],
    })
    expect(col.status).toBe(201)

    // 2. Index documents
    const up = await actingAs(alice).post(`/api/projects/${projectUuid}/collections/products/documents`, {
      documents: [
        { id: '1', title: 'Running Sneaker', description: 'Lightweight foam shoe', category: 'footwear', price: 120, embedding: [1, 0, 0, 0] },
        { id: '2', title: 'Trail Boot', description: 'Waterproof hiking boot', category: 'footwear', price: 180, embedding: [0, 1, 0, 0] },
        { id: '3', title: 'Merino Socks', description: 'Warm wool socks', category: 'apparel', price: 24, embedding: [0, 0, 1, 0] },
      ],
    })
    expect(up.status).toBe(200)
    expect((await up.json<any>()).data.put).toBe(3)

    // 3. Browse documents
    const docs = await (await actingAs(alice).get(`/api/projects/${projectUuid}/collections/products/documents`)).json<any>()
    expect(docs.data.length).toBe(3)

    // 4. Add synonym ("trainer" <-> "sneaker") and verify search matches
    const syn = await actingAs(alice).put(`/api/projects/${projectUuid}/collections/products/synonyms/footwear-syn`, {
      synonyms: ['sneaker', 'trainer'],
    })
    expect(syn.status).toBe(200)

    const synSearch = await (await actingAs(alice).post(`/api/projects/${projectUuid}/collections/products/search`, {
      q: 'trainer',
      facets: ['category'],
    })).json<any>()
    expect(synSearch.data.found).toBe(1)
    expect(synSearch.data.hits[0].id).toBe('1')
    expect(synSearch.data.facets.category[0]).toEqual({ value: 'footwear', count: 1 })

    // 5. Add curation rule pinning doc 3 for "boot" and excluding doc 2
    const cur = await actingAs(alice).put(`/api/projects/${projectUuid}/collections/products/curations/pin-socks`, {
      query: 'boot',
      match: 'exact',
      includes: [{ id: '3', position: 1 }],
      excludes: [{ id: '2' }],
    })
    expect(cur.status).toBe(200)

    const curSearch = await (await actingAs(alice).post(`/api/projects/${projectUuid}/collections/products/search`, {
      q: 'boot',
    })).json<any>()
    expect(curSearch.data.hits.map((h: any) => h.id)).toEqual(['3'])

    // 6. Hybrid search & zero-result query
    const hybrid = await (await actingAs(alice).post(`/api/projects/${projectUuid}/collections/products/search`, {
      q: 'sneaker',
      hybrid: { field: 'embedding', values: [1, 0, 0, 0], k: 3 },
    })).json<any>()
    expect(hybrid.data.found).toBeGreaterThanOrEqual(1)

    const miss = await (await actingAs(alice).post(`/api/projects/${projectUuid}/collections/products/search`, {
      q: 'nonexistent-xylophone-term',
    })).json<any>()
    expect(miss.data.found).toBe(0)

    // 7. Analytics reports top queries, zero-result queries, and latency
    const analytics = await (await actingAs(alice).get(`/api/projects/${projectUuid}/analytics`)).json<any>()
    expect(analytics.data.summary.totalSearches).toBe(4)
    expect(analytics.data.summary.zeroResultCount).toBe(1)
    expect(analytics.data.noResultQueries[0].query).toBe('nonexistent-xylophone-term')
    expect(analytics.data.modes.hybrid).toBe(1)
    expect(analytics.data.poolUsage.documents).toBe(3)
  })

  it('supports multi-language stemming on collections and matches inflected words', async () => {
    const created = await actingAs(alice).post(`/api/projects/${projectUuid}/collections`, {
      name: 'articles',
      fields: ['title', 'body'],
      stem: 'en',
    })
    expect(created.status).toBe(201)
    expect((await created.json<any>()).data.stem).toBe('en')

    const listed = await (await actingAs(alice).get(`/api/projects/${projectUuid}/collections`)).json<any>()
    const articles = listed.data.find((c: any) => c.name === 'articles')
    expect(articles?.stem).toBe('en')

    const up = await actingAs(alice).post(`/api/projects/${projectUuid}/collections/articles/documents`, {
      documents: [
        { id: 'a1', title: 'Running distributed search', body: 'Nodes connected over private VPC' },
        { id: 'a2', title: 'Static site builds', body: 'Compiled templates' },
      ],
    })
    expect(up.status).toBe(200)

    const stemSearch = await (await actingAs(alice).post(`/api/projects/${projectUuid}/collections/articles/search`, {
      q: 'run connections',
    })).json<any>()
    expect(stemSearch.data.found).toBe(1)
    expect(stemSearch.data.hits[0].id).toBe('a1')

    // Rejects unknown stem language
    const badStem = await actingAs(alice).post(`/api/projects/${projectUuid}/collections`, {
      name: 'invalid-stem',
      fields: ['title'],
      stem: 'klingon',
    })
    expect(badStem.status).toBe(422)
  })
})

const ZIG_SEARCH_BIN = '/Users/chris/Code/Libraries/zig-search/zig-out/bin/zig-search'

describe('S2 live zig-search binary E2E (signup -> pool -> index -> search)', () => {
  let proc: ReturnType<typeof Bun.spawn> | null = null
  let dataDir = ''
  const port = 18_400 + Math.floor(Math.random() * 500)
  const adminKey = 'searchhq-live-e2e-root-key'

  beforeAll(async () => {
    if (!existsSync(ZIG_SEARCH_BIN))
      return
    dataDir = mkdtempSync(join(tmpdir(), 'searchhq-live-pool-'))
    proc = Bun.spawn([ZIG_SEARCH_BIN, 'serve', dataDir, '--host', '127.0.0.1', '--port', String(port), '--threads', '2', '--no-sync'], {
      env: { ...process.env, ZIG_SEARCH_ADMIN_KEY: adminKey },
      stdout: 'pipe',
      stderr: 'pipe',
    })
    const url = `http://127.0.0.1:${port}`
    let healthy = false
    for (let i = 0; i < 60; i++) {
      try {
        const r = await fetch(`${url}/health`)
        if (r.ok) {
          healthy = true
          break
        }
      }
      catch {}
      await Bun.sleep(50)
    }
    if (!healthy)
      throw new Error(`zig-search serve did not become healthy on ${url}`)
    configurePoolRuntime({ url, adminKey })
  }, 30_000)

  afterAll(async () => {
    configurePoolRuntime(null)
    if (proc) {
      try {
        proc.kill('SIGKILL')
      }
      catch {}
      await proc.exited.catch(() => {})
      proc = null
    }
    if (dataDir)
      rmSync(dataDir, { recursive: true, force: true })
  })

  it('provisions a live namespace on zig-search, indexes documents, and answers search queries', async () => {
    if (!existsSync(ZIG_SEARCH_BIN))
      return

    const created = await actingAs(alice).post('/api/projects', { name: 'Live Engine App' })
    expect(created.status).toBe(201)
    const { data: project, pool } = await created.json<any>()
    expect(pool.namespace).toContain('live-engine-app')

    const col = await actingAs(alice).post(`/api/projects/${project.uuid}/collections`, {
      name: 'streets',
      fields: ['name', 'city'],
      columns: [{ name: 'country', type: 'keyword' }],
    })
    expect(col.status).toBe(201)

    const indexed = await actingAs(alice).post(`/api/projects/${project.uuid}/collections/streets/documents`, {
      documents: [
        { id: 's1', name: 'Hopeman Close', city: 'Elgin', country: 'GB' },
        { id: 's2', name: 'Rue de Rivoli', city: 'Paris', country: 'FR' },
      ],
    })
    expect(indexed.status).toBe(200)
    expect((await indexed.json<any>()).data.put).toBe(2)

    const searched = await actingAs(alice).post(`/api/projects/${project.uuid}/collections/streets/search`, {
      q: 'hopeman c',
    })
    expect(searched.status).toBe(200)
    const searchJson = await searched.json<any>()
    expect(searchJson.data.found).toBeGreaterThanOrEqual(1)
    expect(searchJson.data.hits[0].document.name).toBe('Hopeman Close')

    const poolInfo = await (await actingAs(alice).get(`/api/projects/${project.uuid}/pool`)).json<any>()
    expect(poolInfo.data.counts.collections).toBe(1)
    expect(poolInfo.data.counts.documents).toBe(2)
    expect(poolInfo.data.usage.searches).toBeGreaterThanOrEqual(1)

    // Ensure the DB row exists too
    expect(await Project.where('uuid', project.uuid).first()).toBeTruthy()
  })
})
