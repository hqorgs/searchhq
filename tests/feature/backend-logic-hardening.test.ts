import { beforeAll, describe, expect, it } from 'bun:test'
import { actingAs, featureTest } from '@stacksjs/testing'
import { refreshDatabase } from '@stacksjs/testing/database'
import { calculateInvoicePreview, changeTeamPlan, ensureTeamBilling, recordSearchUsage, updateTeamSpendCap } from '../../app/Billing/billing'
import { db } from '@stacksjs/database'
import Cluster from '../../app/Models/Cluster'
import PoolNamespace from '../../app/Models/PoolNamespace'
import Project from '../../app/Models/Project'
import TeamBilling from '../../app/Models/TeamBilling'
import { checkKeyRules } from '../../app/Support/apiKeys'
import { buildClusterPlan, clusterHostname, generateClusterIamPolicy, markClusterRunning, validateClusterVersion } from '../../app/Support/clusters'
import { clearOpsAlerts } from '../../app/Support/opsAlerts'
import { configurePoolRuntime, createCollection, getNamespaceUsage, resetMemoryPool, searchCollection, upsertDocuments } from '../../app/Support/zigSearchPool'
import { owner } from '../fixtures/accounts'

let alice: any
let aliceTeam: number

describe('Backend logic hardening', () => {
  beforeAll(async () => {
    resetMemoryPool()
    configurePoolRuntime(null)
    clearOpsAlerts()
    await refreshDatabase()
    const a = await owner('HardeningAlice')
    alice = a.user
    aliceTeam = a.teamId
    // Clusters and spend caps are plan features.
    await changeTeamPlan(aliceTeam, 'starter')
  }, 60_000)

  describe('Billing rollover, invoice clamping, and spend-cap safety', () => {
    it('rejects non-positive and non-integer search usage counts', async () => {
      for (const bad of [0, -10, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
        let threw = false
        try {
          await recordSearchUsage(aliceTeam, bad)
        }
        catch (err: any) {
          threw = true
          expect(err?.statusCode ?? err?.status).toBe(422)
        }
        expect(threw).toBe(true)
      }
    })

    it('does not mutate monthlySearches or overageCents when blocked by spend cap', async () => {
      await updateTeamSpendCap(aliceTeam, 100) // $1.00 cap
      const before = await ensureTeamBilling(aliceTeam)
      const beforeSearches = Number(before.monthlySearches ?? 0)
      const beforeOverage = Number(before.overageCents ?? 0)

      // 2M searches on starter (1M included, 1M overage = 10 blocks x $2 = $20 > $1 cap)
      const blocked = await recordSearchUsage(aliceTeam, 2_000_000)
      expect(blocked.allowed).toBe(false)

      const after = await TeamBilling.where('team_id', aliceTeam).first()
      expect(Number(after?.monthlySearches ?? 0)).toBe(beforeSearches)
      expect(Number(after?.overageCents ?? 0)).toBe(beforeOverage)

      // Remove cap so later billing tests run cleanly
      await updateTeamSpendCap(aliceTeam, null)
    })

    it('rolls over billing period automatically once periodEnd passes', async () => {
      // A team of its own: this one ends up in next month.
      const { teamId: rolling } = await owner('HardeningRollover')
      await recordSearchUsage(rolling, 500)
      const current = await ensureTeamBilling(rolling)
      expect(Number(current.monthlySearches ?? 0)).toBeGreaterThanOrEqual(500)

      const nextMonth = new Date(new Date(String(current.periodEnd)).getTime() + 60_000)
      const rolled = await ensureTeamBilling(rolling, nextMonth)
      expect(Number(rolled.monthlySearches ?? 0)).toBe(0)
      expect(Number(rolled.overageCents ?? 0)).toBe(0)
      expect(Number(rolled.dedicatedHours ?? 0)).toBe(0)
      expect(String(rolled.periodStart)).not.toBe(String(current.periodStart))
    })

    it('clamps active cluster billable hours to the current billing period', async () => {
      const now = new Date()
      const periodStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString()
      const periodEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59)).toISOString()
      const billingRow = await ensureTeamBilling(aliceTeam)
      await billingRow.update({ periodStart, periodEnd })

      const created = await actingAs(alice).post('/api/clusters', {
        name: 'Period Clamp Test',
        size: 's-2vcpu-4gb',
        region: 'nbg1',
        replicas: 0,
      })
      expect(created.status).toBe(201)
      const { data: cluster } = await created.json<any>()

      // Running since 90 days ago, well before the current periodStart
      const row = await Cluster.where('uuid', cluster.id).first()
      expect(row).toBeDefined()
      await markClusterRunning(row!, new Date(new Date(periodStart).getTime() - 90 * 86_400_000))

      const refreshedBilling = await ensureTeamBilling(aliceTeam)
      const preview = await calculateInvoicePreview(refreshedBilling, aliceTeam)
      const line = preview.lineItems.find(l => l.code === `cluster.${cluster.slug}`)
      expect(line).toBeDefined()
      // Max hours in a single month is ~744, never 90+ days (> 2,160 hours)
      expect(line!.quantity).toBeLessThanOrEqual(745)

      await actingAs(alice).delete(`/api/clusters/${cluster.id}`)
    })
  })

  describe('zigSearchPool filtering, sorting, typos, RRF hybrid, and schema validation', () => {
    it('supports filters, sorting, typo tolerance, RRF hybrid ranking, UTF-8 bytes, and schema checks', async () => {
      const createdProj = await actingAs(alice).post('/api/projects', { name: 'Pool Hardening App' })
      expect(createdProj.status).toBe(201)
      const projUuid = (await createdProj.json<any>()).data.uuid
      const projRow = await Project.where('uuid', projUuid).first()
      expect(projRow).toBeDefined()
      const project = { id: Number(projRow!.id), team_id: aliceTeam, slug: String(projRow!.slug) }

      // Invalid column type and invalid vector dims rejected with 422
      for (const badSchema of [
        { name: 'bad_col', fields: ['title'], columns: [{ name: 'price', type: 'invalid' as any }] },
        { name: 'bad_vec', fields: ['title'], vectors: [{ name: 'emb', dims: 0 }] },
        { name: 'bad_vec_hi', fields: ['title'], vectors: [{ name: 'emb', dims: 8192 }] },
      ]) {
        let threw = false
        try {
          await createCollection(project, badSchema)
        }
        catch (err: any) {
          threw = true
          expect(err?.statusCode ?? err?.status).toBe(422)
        }
        expect(threw).toBe(true)
      }

      await createCollection(project, {
        name: 'catalog',
        fields: ['title', 'city'],
        columns: [
          { name: 'country', type: 'keyword' },
          { name: 'price', type: 'float' },
        ],
        vectors: [{ name: 'emb', dims: 3, metric: 'cosine', quantization: 'int8' }],
      })

      await upsertDocuments(project, 'catalog', [
        { id: '1', title: 'Café Runner', city: 'Paris', country: 'FR', price: 120, emb: [1, 0, 0] },
        { id: '2', title: 'Street Racer', city: 'London', country: 'GB', price: 85, emb: [0.95, 0.2, 0] },
        { id: '3', title: 'Alpine Trail', city: 'Zurich', country: 'CH', price: 190, emb: [0, 1, 0] },
        { id: '4', title: 'Urban Runner', city: 'London', country: 'GB', price: 60, emb: [0.2, 0.9, 0] },
      ])

      // Multi-byte UTF-8 accounting ('é' is 2 bytes in UTF-8 vs 1 UTF-16 code unit)
      const usage = await getNamespaceUsage(project)
      expect(usage.usage.bytes_in).toBeGreaterThan(0)

      // Filter with AND + numeric comparison + custom sort ascending
      const filtered = await searchCollection(project, 'catalog', {
        q: '*',
        filter: 'country = GB AND price >= 60',
        sort: 'price',
      })
      expect(filtered.found).toBe(2)
      expect(filtered.hits.map(h => h.id)).toEqual(['4', '2'])

      // Filter with !=
      const excludedCountry = await searchCollection(project, 'catalog', {
        q: '*',
        filter: 'country != CH',
        sort: '-price',
      })
      expect(excludedCountry.found).toBe(3)
      expect(excludedCountry.hits[0]?.id).toBe('1')

      // Typo tolerance (1 edit: 'runer' -> 'runner')
      const typoMiss = await searchCollection(project, 'catalog', { q: 'runer', typos: 0 })
      expect(typoMiss.found).toBe(0)
      const typoHit = await searchCollection(project, 'catalog', { q: 'runer', typos: 1 })
      expect(typoHit.found).toBe(2)

      // True RRF hybrid fusion: doc 1 matches both 'runner' and vector [1,0,0], so it wins with half of 1/(60+1) from each
      const hybrid = await searchCollection(project, 'catalog', {
        q: 'runner',
        hybrid: { field: 'emb', values: [1, 0, 0], k: 4, rrf_k: 60 },
      })
      expect(hybrid.hits[0]?.id).toBe('1')
      expect(hybrid.hits[0]!.score).toBeLessThanOrEqual(1 / 61 + 0.0001)
      expect(hybrid.hits[0]!.score).toBeGreaterThan(0.5 / 61)
    })
  })

  describe('Cluster version validation, IAM scoping, and audit trails', () => {
    it('rejects malformed or injection-like cluster versions', async () => {
      expect(validateClusterVersion('latest')).toBe('0.1.1')
      expect(validateClusterVersion('v0.1.0')).toBe('0.1.0')
      expect(validateClusterVersion('0.1.1')).toBe('0.1.1')
      expect(() => validateClusterVersion('1.2.3')).toThrow('Unknown zig-search version')
      expect(() => validateClusterVersion('0.1.0', '0.1.1')).toThrow('cannot go back')

      for (const bad of ['0.1.1; rm -rf /', '../latest', '1.0', 'v1.0.0 && id']) {
        expect(() => validateClusterVersion(bad)).toThrow()
      }

      const badCreate = await actingAs(alice).post('/api/clusters', {
        name: 'Inject Test',
        size: 's-2vcpu-4gb',
        region: 'nbg1',
        version: '0.1.1; whoami',
      })
      expect(badCreate.status).toBe(422)
    })

    it('lets the AWS policy change, terminate or command only the cluster\'s own machines', () => {
      const policy = generateClusterIamPolicy('aws', {
        resourceId: 'prod-eu-t1',
        region: 'eu-central-1',
        backupBucket: 'searchhq-snapshots-prod-eu',
      })
      const statements = (policy.document as any).Statement as any[]
      const allowing = (action: string) => statements.filter(s => [s.Action].flat().includes(action))
      for (const action of ['ec2:TerminateInstances', 'ec2:AttachVolume', 'ec2:ModifyVolume', 'ssm:SendCommand']) {
        // The command document is AWS's own and has no tag of ours.
        const onMachines = allowing(action).filter(s => !String(s.Resource).includes('document/'))
        expect(onMachines.length, action).toBe(1)
        expect(JSON.stringify(onMachines[0].Condition), action).toMatch(/resourceTag\/searchhq-cluster":"prod-eu-t1"/i)
        expect([onMachines[0].Resource].flat().every(r => r.startsWith('arn:aws:ec2:eu-central-1:')), action).toBe(true)
      }
      // Whatever may touch anything at all only reads.
      for (const statement of statements.filter(s => [s.Resource].flat().includes('*')))
        expect([statement.Action].flat().every((a: string) => /:(?:Describe|Get)/.test(a))).toBe(true)
      expect(policy.leastPrivilegeNotes.join(' ')).not.toContain('—')
    })

    it('names buckets and IAM roles per cluster, not per team slug', () => {
      const plan = (teamId: number, slug: string, provider: string, region: string) => buildClusterPlan({
        action: 'create',
        slug,
        hostname: clusterHostname(teamId, slug),
        provider,
        region,
        size: 's-2vcpu-4gb',
        replicas: 0,
      })
      // Two teams may both call a cluster `prod`; bucket and role names are global.
      const a = plan(1, 'prod', 'gcp', 'us-central1')
      const b = plan(2, 'prod', 'gcp', 'us-central1')
      expect(a.optimizations.backup.bucket).not.toBe(b.optimizations.backup.bucket)
      expect((a.iamPolicy.document as any).roleId).not.toBe((b.iamPolicy.document as any).roleId)

      const long = plan(123456, 'x'.repeat(48), 'gcp', 'us-central1')
      expect(long.optimizations.backup.bucket.length).toBeLessThanOrEqual(63)
      expect((long.iamPolicy.document as any).roleId.length).toBeLessThanOrEqual(64)
      expect((long.iamPolicy.document as any).roleId).toMatch(/^[\w.]+$/)
    })
  })

  describe('API key strict IPv6 CIDR validation', () => {
    it('accepts valid RFC 4291 IPv6 addresses/CIDRs and rejects malformed ones', () => {
      for (const valid of ['::1', '::', '2001:db8::1/64', 'fe80::1', '2001:0db8:85a3:0000:0000:8a2e:0370:7334/128']) {
        expect(() => checkKeyRules({
          type: 'admin',
          actions: ['*'],
          collections: [],
          allowedOrigins: [],
          allowedIps: [valid],
        })).not.toThrow()
      }

      for (const invalid of ['::1::2', '1:2', '12345::1', ':', '2001:db8::/129', '1:2:3:4:5:6:7:8::']) {
        expect(() => checkKeyRules({
          type: 'admin',
          actions: ['*'],
          collections: [],
          allowedOrigins: [],
          allowedIps: [invalid],
        })).toThrow()
      }
    })
  })

  describe('Search, analytics, archived-project, and demo endpoint hardening', () => {
    it('validates document payloads, prevents billing on 404s, enforces archived guards, and reports p99 analytics', async () => {
      const createdProj = await actingAs(alice).post('/api/projects', { name: 'Hardened Search App' })
      expect(createdProj.status).toBe(201)
      const projectUuid = (await createdProj.json<any>()).data.uuid

      const colRes = await actingAs(alice).post(`/api/projects/${projectUuid}/collections`, {
        name: 'items',
        fields: ['title'],
      })
      expect(colRes.status).toBe(201)

      // Reject non-object items in documents batch
      const badDocs = await actingAs(alice).post(`/api/projects/${projectUuid}/collections/items/documents`, {
        documents: [null, 'not-an-object'],
      })
      expect(badDocs.status).toBe(422)

      // Reject single-term multi-way synonym without root
      const badSyn = await actingAs(alice).put(`/api/projects/${projectUuid}/collections/items/synonyms/bad-syn`, {
        synonyms: ['lonely'],
      })
      expect(badSyn.status).toBe(422)

      // Non-existent collection search returns 404 and does NOT bill monthlySearches
      const beforeBilling = await ensureTeamBilling(aliceTeam)
      const beforeCount = Number(beforeBilling.monthlySearches ?? 0)
      const missingSearch = await actingAs(alice).post(`/api/projects/${projectUuid}/collections/does_not_exist/search`, {
        q: 'test',
      })
      expect(missingSearch.status).toBe(404)
      const afterBilling = await ensureTeamBilling(aliceTeam)
      expect(Number(afterBilling.monthlySearches ?? 0)).toBe(beforeCount)

      // Valid document + search + analytics with p99LatencyMs and collection filter
      const okPut = await actingAs(alice).post(`/api/projects/${projectUuid}/collections/items/documents`, {
        documents: [{ id: 'i1', title: 'Quantum Widget' }],
      })
      expect(okPut.status).toBe(200)

      const okSearch = await actingAs(alice).post(`/api/projects/${projectUuid}/collections/items/search`, {
        q: 'quantum',
        limit: 'not-a-number',
      })
      expect(okSearch.status).toBe(200)

      const analytics = await actingAs(alice).get(`/api/projects/${projectUuid}/analytics?collection=items`)
      expect(analytics.status).toBe(200)
      const analyticsBody = (await analytics.json<any>()).data
      expect(analyticsBody.summary.totalSearches).toBe(1)
      expect(typeof analyticsBody.summary.p99LatencyMs).toBe('number')

      // The engine admin key is encrypted at rest and read back as plaintext.
      const project = (await Project.where('uuid', projectUuid).first())!
      const raw = await db.selectFrom('pool_namespaces').where('project_id', '=', Number(project.id)).select('engine_admin_key').executeTakeFirst()
      expect(String(raw?.engine_admin_key)).toStartWith('enc:')
      expect(String((await PoolNamespace.where('project_id', Number(project.id)).first())?.engineAdminKey)).toStartWith('zs_')

      // Archive project -> all mutations and searches must return 409
      const arch = await actingAs(alice).post(`/api/projects/${projectUuid}/archive`)
      expect(arch.status).toBe(200)
      // The namespace's engine key is revoked, not just its quota changed.
      const suspended = (await PoolNamespace.where('project_id', Number(project.id)).first())!
      expect(suspended.status).toBe('suspended')
      expect(suspended.engineAdminKey || '').toBe('')

      expect((await actingAs(alice).post(`/api/projects/${projectUuid}/collections/items/search`, { q: 'quantum' })).status).toBe(409)
      expect((await actingAs(alice).delete(`/api/projects/${projectUuid}/collections/items/documents/i1`)).status).toBe(409)
      expect((await actingAs(alice).put(`/api/projects/${projectUuid}/collections/items/synonyms/s1`, { synonyms: ['a', 'b'] })).status).toBe(409)
      expect((await actingAs(alice).put(`/api/projects/${projectUuid}/collections/items/curations/c1`, { query: 'quantum' })).status).toBe(409)
      expect((await actingAs(alice).delete(`/api/projects/${projectUuid}/collections/items`)).status).toBe(409)

      // Restoring issues a fresh engine key, and the data is reachable again.
      expect((await actingAs(alice).post(`/api/projects/${projectUuid}/restore`)).status).toBe(200)
      expect((await PoolNamespace.where('project_id', Number(project.id)).first())?.status).toBe('provisioned')
      expect((await actingAs(alice).post(`/api/projects/${projectUuid}/collections/items/search`, { q: 'quantum' })).status).toBe(200)
    })

    it('returns disjunctive category facets and safely caps long queries on /api/demo/search', async () => {
      const longQuery = `${'hopeman '.repeat(80)}`
      const res = await featureTest().get(`/api/demo/search?q=${encodeURIComponent(longQuery)}`)
      expect(res.status).toBe(200)
      const body = (await res.json<any>()).data
      expect(body.query.length).toBeLessThanOrEqual(200)

      // Disjunctive facets: filtering by category=engine still returns facet counts for other categories
      const filtered = await featureTest().get('/api/demo/search?category=engine')
      expect(filtered.status).toBe(200)
      const filteredBody = (await filtered.json<any>()).data
      expect(filteredBody.hits.every((h: any) => h.document.category === 'engine')).toBe(true)
      expect(filteredBody.facets.category.length).toBeGreaterThan(1)
    })
  })
})
