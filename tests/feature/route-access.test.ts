import type { Person, Role } from '../fixtures/accounts'
import { beforeAll, beforeEach, describe, expect, it } from 'bun:test'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { db } from '@stacksjs/database'
import { resetRateLimiters } from '@stacksjs/router'
import { actingAs, featureTest } from '@stacksjs/testing'
import { refreshDatabase } from '@stacksjs/testing/database'
import { ROLES, teamWithRoles } from '../fixtures/accounts'

/**
 * Who may call each route of routes/api.ts, written out rather than read from
 * config, so a changed permission or a forgotten middleware fails here.
 */
const EVERYONE: Role[] = ['owner', 'admin', 'billing', 'member', 'viewer']
const READERS: Role[] = ['owner', 'admin', 'member', 'viewer']
const WRITERS: Role[] = ['owner', 'admin', 'member']
const MANAGERS: Role[] = ['owner', 'admin']
const PAYERS: Role[] = ['owner', 'billing']

interface Access { route: string, who: Role[] | 'public', body?: Record<string, unknown>, headers?: Record<string, string> }

/** What a browser adds to a form post from one of our own pages. */
const OWN_PAGE = { 'sec-fetch-site': 'same-origin' }

const collection = '/projects/{project}/collections/{collection}'
const routes: Access[] = [
  { route: 'get /projects', who: READERS },
  { route: 'post /projects', who: WRITERS, body: {} },
  { route: 'patch /projects/{project}', who: WRITERS, body: { name: 'Taken over' } },
  { route: 'post /projects/{project}/archive', who: WRITERS },
  { route: 'post /projects/{project}/restore', who: WRITERS },
  { route: 'delete /projects/{project}', who: MANAGERS, body: {} },
  { route: 'get /projects/{project}/keys', who: READERS },
  { route: 'post /projects/{project}/keys', who: WRITERS, body: { name: 'Stolen', type: 'admin' } },
  { route: 'patch /projects/{project}/keys/{key}', who: WRITERS, body: { name: 'Renamed' } },
  { route: 'post /projects/{project}/keys/{key}/rotate', who: WRITERS },
  { route: 'post /projects/{project}/keys/{key}/revoke', who: WRITERS },
  { route: 'get /projects/{project}/pool', who: READERS },
  { route: 'post /projects/{project}/pool/sync', who: WRITERS },
  { route: 'get /projects/{project}/collections', who: READERS },
  { route: 'post /projects/{project}/collections', who: WRITERS, body: { name: 'planted', fields: ['title'] } },
  { route: `delete ${collection}`, who: WRITERS },
  { route: `patch ${collection}`, who: WRITERS, body: { fields: ['stolen'], columns: [] } },
  { route: `post ${collection}/copy`, who: WRITERS, body: { name: 'copied' } },
  { route: `delete ${collection}/documents`, who: WRITERS },
  { route: `get ${collection}/documents`, who: READERS },
  { route: `post ${collection}/documents`, who: WRITERS, body: { documents: [{ id: 'planted', title: 'Planted' }] } },
  { route: `get ${collection}/export`, who: READERS },
  { route: `get ${collection}/documents/{doc}`, who: READERS },
  { route: `delete ${collection}/documents/{doc}`, who: WRITERS },
  { route: `post ${collection}/search`, who: WRITERS, body: { q: 'red' } },
  { route: `get ${collection}/synonyms`, who: READERS },
  { route: `put ${collection}/synonyms/{rule}`, who: WRITERS, body: { synonyms: ['a', 'b'] } },
  { route: `delete ${collection}/synonyms/{rule}`, who: WRITERS },
  { route: `get ${collection}/curations`, who: READERS },
  { route: `put ${collection}/curations/{rule}`, who: WRITERS, body: { query: 'red', includes: [{ id: '1', position: 1 }] } },
  { route: `delete ${collection}/curations/{rule}`, who: WRITERS },
  { route: `post ${collection}/rules`, who: WRITERS, body: { synonyms: [{ id: 'planted', synonyms: ['a', 'b'] }] } },
  { route: 'get /projects/{project}/aliases', who: READERS },
  { route: 'put /projects/{project}/aliases/{alias}', who: WRITERS, body: { collection: 'shoes' } },
  { route: 'delete /projects/{project}/aliases/{alias}', who: WRITERS },
  { route: 'get /projects/{project}/presets', who: READERS },
  { route: 'put /projects/{project}/presets/{preset}', who: WRITERS, body: { value: { q: '*' } } },
  { route: 'delete /projects/{project}/presets/{preset}', who: WRITERS },
  { route: 'get /projects/{project}/stopwords', who: READERS },
  { route: 'put /projects/{project}/stopwords/{set}', who: WRITERS, body: { stopwords: ['the'] } },
  { route: 'delete /projects/{project}/stopwords/{set}', who: WRITERS },
  { route: 'get /projects/{project}/analytics', who: READERS },
  { route: 'get /management-keys', who: MANAGERS },
  { route: 'post /management-keys', who: MANAGERS, body: { name: 'Planted' } },
  { route: 'delete /management-keys/{key}', who: MANAGERS },
  { route: 'get /clusters', who: READERS },
  { route: 'post /clusters', who: MANAGERS, body: {} },
  { route: 'get /clusters/{cluster}', who: READERS },
  { route: 'post /clusters/{cluster}/resize', who: MANAGERS, body: { size: 'm-4vcpu-8gb' } },
  { route: 'post /clusters/{cluster}/replace', who: MANAGERS, body: {} },
  { route: 'delete /clusters/{cluster}', who: MANAGERS },
  { route: 'get /clusters/{cluster}/status', who: READERS },
  { route: 'get /status/{cluster}', who: 'public' },
  { route: 'get /demo/search', who: 'public' },
  { route: 'get /site-search', who: 'public' },
  { route: 'get /health', who: 'public' },
  { route: 'get /health/history', who: 'public' },
  { route: 'get /health/incidents', who: 'public' },
  { route: 'post /widget-searches', who: 'public' },
  { route: 'post /csp-report', who: 'public' },
  { route: 'get /openapi.json', who: 'public' },
  { route: 'get /billing', who: ['owner', 'admin', 'billing'] },
  { route: 'post /billing/plan', who: PAYERS, body: {} },
  { route: 'post /billing/checkout', who: PAYERS, body: {} },
  { route: 'post /billing/portal', who: PAYERS },
  { route: 'patch /billing/spend-cap', who: PAYERS, body: {} },
  { route: 'patch /billing/email', who: PAYERS, body: {} },
  { route: 'patch /billing/details', who: PAYERS, body: {} },
  { route: 'get /billing/invoices', who: ['owner', 'admin', 'billing'] },
  { route: 'get /billing/invoices/{invoice}', who: ['owner', 'admin', 'billing'] },
  // Stripe's signature stands in for a session, and this has none.
  { route: 'post /webhooks/stripe', who: 'public' },
  { route: 'get /team', who: EVERYONE },
  { route: 'get /team/settings', who: EVERYONE },
  { route: 'patch /team/settings', who: MANAGERS, body: {} },
  // A display preference in a cookie: no session, but only from our own pages.
  { route: 'post /theme', who: 'public', body: { scheme: 'dark', theme: 'velvet-dusk' }, headers: OWN_PAGE },
  { route: 'get /desktop/overview', who: EVERYONE },
  { route: 'get /csrf-token', who: 'public' },
  { route: 'get /audit-log', who: MANAGERS },
  { route: 'get /audit-log/export', who: MANAGERS },
  { route: 'get /audit-log/actors', who: MANAGERS },
  { route: 'get /audit-log/webhooks', who: MANAGERS },
  { route: 'post /audit-log/webhooks', who: MANAGERS, body: {} },
  { route: 'patch /audit-log/webhooks/{webhook}', who: MANAGERS, body: { events: ['audit.entry'] } },
  { route: 'delete /audit-log/webhooks/{webhook}', who: MANAGERS },
  { route: 'post /audit-log/webhooks/{webhook}/rotate', who: MANAGERS },
  { route: 'post /audit-log/webhooks/{webhook}/resume', who: MANAGERS },
  { route: 'post /audit-log/webhooks/{webhook}/test', who: MANAGERS },
]

interface Declared { route: string, action: string }

/** Every route a route file declares, with its group's prefix, as `get /path`. */
function declared(file: string): Declared[] {
  const found: Declared[] = []
  let prefix = ''
  for (const line of readFileSync(resolve(file), 'utf8').split('\n')) {
    prefix = /^route\.group\(\{ prefix: '([^']+)'/.exec(line)?.[1] ?? (line.startsWith('})') ? '' : prefix)
    const match = /^\s*route\.(get|post|put|patch|delete)\('([^']+)', '([^']+)'/.exec(line)
    if (match)
      found.push({ route: `${match[1]} ${line.startsWith(' ') ? prefix : ''}${match[2]}`.replace(/(.)\/$/, '$1'), action: match[3]! })
  }
  return found
}

let acme: Awaited<ReturnType<typeof teamWithRoles>>
let globex: Awaited<ReturnType<typeof teamWithRoles>>

type Params = Record<string, string>
const NOWHERE: Params = { project: crypto.randomUUID(), cluster: crypto.randomUUID(), key: crypto.randomUUID(), webhook: crypto.randomUUID(), collection: 'none', doc: 'none', rule: 'none', alias: 'none', preset: 'none', set: 'none' }

async function call(as: Person | null, { route, body, headers }: Access, params: Params): Promise<number> {
  const [method, path] = route.split(' ') as ['get' | 'post' | 'put' | 'patch' | 'delete', string]
  const url = `/api${path.replace(/\{(\w+)\}/g, (_, name) => params[name]!)}`
  const signedIn = as ? actingAs(as) : featureTest()
  const client = headers ? signedIn.withHeaders(headers) : signedIn
  return (await (method === 'get' ? client.get(url) : method === 'delete' ? client.delete(url) : client[method](url, body ?? {}))).status
}

// Every test file calls from the same address, and some routes count the calls.
beforeEach(() => resetRateLimiters())

beforeAll(async () => {
  await refreshDatabase()
  acme = await teamWithRoles('Acme')
  globex = await teamWithRoles('Globex')
}, 60_000)

describe('who may call each route', () => {
  it('covers every route there is, and every route has an action', () => {
    const inFile = declared('routes/api.ts')
    expect(routes.map(entry => entry.route).sort()).toEqual(inFile.map(entry => entry.route).sort())
    for (const { route, action } of [...inFile, ...declared('routes/hq.ts')])
      expect(['app', 'node_modules/@stacksjs/defaults/app'].some(root => existsSync(resolve(root, `${action}.ts`))), `${route} -> ${action}`).toBe(true)
  })

  it('serves every route file it has', () => {
    const registry = readFileSync(resolve('app/Routes.ts'), 'utf8')
    for (const file of new Bun.Glob('*.ts').scanSync('routes'))
      expect(registry, file).toContain(`'${file.replace(/\.ts$/, '')}'`)
  })

  // Against ids that do not exist, so a request that gets through changes nothing.
  it.each([...ROLES])('%s', async (role) => {
    const wrong: string[] = []
    for (const entry of routes) {
      const status = await call(acme.people[role], entry, NOWHERE)
      const allowed = entry.who === 'public' || entry.who.includes(role)
      if (allowed ? status === 401 || status === 403 || status >= 500 : status !== 403)
        wrong.push(`${entry.route} answered ${status}, and ${role} ${allowed ? 'may' : 'may not'} call it`)
    }
    expect(wrong).toEqual([])
  }, 60_000)

  it('asks everybody else to sign in', async () => {
    const wrong: string[] = []
    for (const entry of routes) {
      const status = await call(null, entry, NOWHERE)
      if (entry.who === 'public' ? status === 401 || status === 403 || status >= 500 : status !== 401)
        wrong.push(`${entry.route} answered ${status}`)
    }
    expect(wrong).toEqual([])
  }, 60_000)

  it('stores a dashboard theme only for a post from our own pages', async () => {
    const theme = routes.find(entry => entry.route === 'post /theme')!
    expect(await call(null, theme, NOWHERE)).toBe(303)
    expect(await call(null, { ...theme, headers: undefined }, NOWHERE)).toBe(403)
    expect(await call(null, { ...theme, headers: { 'origin': 'https://evil.example', 'sec-fetch-site': 'cross-site' } }, NOWHERE)).toBe(403)
    expect(await call(null, { ...theme, body: { scheme: 'dark', theme: 'not-a-theme' } }, NOWHERE)).toBe(422)
  })

  it('makes keys only for a verified address, and still lets the others be revoked', async () => {
    const { owner } = acme.people
    await db.updateTable('users').set({ email_verified_at: null } as never).where('id', '=', owner.id).execute()
    try {
      const status = (route: string) => call(owner, routes.find(entry => entry.route === route)!, NOWHERE)
      expect(await status('post /projects/{project}/keys')).toBe(403)
      expect(await status('post /projects/{project}/keys/{key}/rotate')).toBe(403)
      expect(await status('post /projects/{project}/keys/{key}/revoke')).toBe(404)
    }
    finally {
      await db.updateTable('users').set({ email_verified_at: new Date().toISOString() } as never).where('id', '=', owner.id).execute()
    }
  })
})

describe('another team\'s data', () => {
  let theirs: Params

  /** Everything Acme has that a request from Globex could have changed. */
  async function acmeState(): Promise<string> {
    const as = actingAs(acme.people.owner)
    const read = async (path: string) => (await (await as.get(path)).json<{ data: unknown }>()).data
    const base = `/api/projects/${theirs.project}`
    return JSON.stringify([
      await read('/api/projects?archived=1'),
      await read(`${base}/keys`),
      await read(`${base}/collections`),
      await read(`${base}/collections/shoes/documents`),
      await read(`${base}/collections/shoes/synonyms`),
      await read(`${base}/collections/shoes/curations`),
      await read(`${base}/aliases`),
      await read(`${base}/presets`),
      await read(`${base}/stopwords`),
      await db.selectFrom('clusters').where('team_id', '=', acme.id).selectAll().execute(),
    ])
  }

  beforeAll(async () => {
    const as = actingAs(acme.people.owner)
    // Clusters need a plan that includes them. Globex gets one too, so its
    // requests are refused for whose cluster it is and not for the plan.
    for (const team of [acme, globex]) {
      await actingAs(team.people.owner).get('/api/billing')
      await db.updateTable('team_billings').set({ plan_tier: 'growth' } as never).where('team_id', '=', team.id).execute()
    }
    const made = async (path: string, body: Record<string, unknown>) => {
      const res = await as.post(path, body)
      expect(res.status, path).toBe(201)
      return (await res.json<{ data: any }>()).data
    }
    const project = (await made('/api/projects', { name: 'Shop' })).uuid
    const key = await made(`/api/projects/${project}/keys`, { name: 'Server', type: 'admin' })
    await made(`/api/projects/${project}/collections`, { name: 'shoes', fields: ['title'] })
    const base = `/api/projects/${project}/collections/shoes`
    expect((await as.post(`${base}/documents`, { documents: [{ id: '1', title: 'Red shoe' }] })).status).toBe(200)
    expect((await as.put(`${base}/synonyms/red`, { synonyms: ['red', 'crimson'] })).status).toBe(200)
    expect((await as.put(`${base}/curations/red`, { query: 'red', includes: [{ id: '1', position: 1 }] })).status).toBe(200)
    const cluster = await made('/api/clusters', { name: 'Prod', provider: 'aws', region: 'us-east-1', size: 's-2vcpu-4gb', replicas: 0 })
    theirs = { project, cluster: cluster.id, key: key.uuid ?? key.id, collection: 'shoes', doc: '1', rule: 'red' }
  }, 60_000)

  it('is not found, whatever is asked of it, and does not change', async () => {
    const before = await acmeState()
    const scoped = routes.filter(({ route, who }) => who !== 'public' && /\{(?:project|cluster)\}/.test(route))
    expect(scoped.length).toBeGreaterThan(25)
    const wrong: string[] = []
    for (const entry of scoped) {
      const status = await call(globex.people.owner, entry, theirs)
      if (status !== 404)
        wrong.push(`${entry.route} answered ${status}`)
      // The owner's own request gets through, so the 404 is about whose it is.
      if (entry.route.startsWith('get ') && await call(acme.people.owner, entry, theirs) !== 200)
        wrong.push(`${entry.route} is not there for its own team`)
    }
    expect(wrong).toEqual([])
    expect(await acmeState()).toBe(before)
  }, 60_000)

  it('is not reachable through a project of one\'s own', async () => {
    const own = (await (await actingAs(globex.people.owner).post('/api/projects', { name: 'Mine' })).json<{ data: any }>()).data.uuid
    for (const entry of routes.filter(({ route }) => route.includes('{key}')))
      expect(await call(globex.people.owner, entry, { ...theirs, project: own }), entry.route).toBe(404)
  })
})
