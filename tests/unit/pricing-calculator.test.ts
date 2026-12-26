import { describe, expect, it } from 'bun:test'
import searchhq from '../../config/searchhq'
import { catalog, estimatePricing, planCards } from '../../resources/data/pricing'
import { mapshqRun } from '../../resources/data/benchmarks'

/**
 * The pricing estimator charges what billing charges (app/Billing/billing.ts):
 * the cheapest pool plan that holds the workload plus overage in started
 * blocks of 100,000 searches, or, for a dedicated cluster, the cheapest plan
 * that includes clusters plus each node's hourly fee for the month. The cloud
 * bill is the provider's own.
 */
describe('pricing estimator', () => {
  const tiers = searchhq.pool.tiers

  it('keeps a small workload on Free, at no charge', () => {
    const est = estimatePricing({ hosting: 'pool', documents: 40_000, monthlySearches: 40_000, vectorDims: 0 })
    expect(est.fits).toBe(true)
    expect(est.tier.id).toBe('free')
    expect(est.searchhqCents).toBe(0)
    expect(est.totalUsd).toBe(0)
  })

  it('moves to a paid plan when Free\'s hard limits would refuse the workload', () => {
    const est = estimatePricing({ hosting: 'pool', documents: 40_000, monthlySearches: tiers.free.includedSearches + 1, vectorDims: 0 })
    expect(est.tier.id).toBe('starter')
    expect(est.planCents).toBe(tiers.starter.monthlyCents)
    expect(est.overageCents).toBe(0)
  })

  it('bills overage in started blocks of 100,000, as billing does', () => {
    const est = estimatePricing({ hosting: 'pool', documents: 500_000, monthlySearches: tiers.starter.includedSearches + 150_000, vectorDims: 0 })
    expect(est.tier.id).toBe('starter')
    expect(est.overageSearches).toBe(150_000)
    expect(est.overageCents).toBe(2 * tiers.starter.overageCentsPer100k)
    expect(est.searchhqCents).toBe(tiers.starter.monthlyCents + 2 * tiers.starter.overageCentsPer100k)
  })

  it('picks whichever plan is cheaper once overage is counted', () => {
    // 10M searches: Starter is $29 + 90 blocks at $1.50 = $164; Growth is $99 + 50 at $1.00 = $149.
    const est = estimatePricing({ hosting: 'pool', documents: 500_000, monthlySearches: 10_000_000, vectorDims: 0 })
    expect(est.tier.id).toBe('growth')
    expect(est.searchhqCents).toBe(14_900)
  })

  it('says when the shared pool cannot hold the documents', () => {
    const est = estimatePricing({ hosting: 'pool', documents: tiers.scale.maxDocuments + 1, monthlySearches: 1_000_000, vectorDims: 0 })
    expect(est.fits).toBe(false)
    expect(est.notes.join(' ')).toContain('dedicated cluster')
  })

  it('prices a dedicated cluster as the plan plus each node-hour, with the cloud bill apart', () => {
    const est = estimatePricing({ hosting: 'dedicated', provider: 'hetzner', documents: 15_500_000, monthlySearches: 10_000_000, vectorDims: 0, consensus: 'single-writer', replicas: 1, clusters: 1 })
    const medium = searchhq.clusters.sizes.find(size => size.id === 'm-4vcpu-8gb')!
    const hetzner = searchhq.clusters.providers.find(provider => provider.id === 'hetzner')!
    expect(est.tier.id).toBe('starter')
    expect(est.size?.id).toBe('m-4vcpu-8gb')
    expect(est.totalNodes).toBe(2)
    expect(est.clusterFeeCents).toBe(medium.hourlyCents * 2 * 730)
    expect(est.cloudUsd).toBe(hetzner.instances['m-4vcpu-8gb'].monthlyUsd * 2)
    expect(est.searchhqCents).toBe(tiers.starter.monthlyCents + est.clusterFeeCents)
    expect(est.totalUsd).toBe(est.searchhqCents / 100 + est.cloudUsd)
  })

  it('gives the disk the recorded run used, and memory to spare for the file cache', () => {
    const measured = mapshqRun.engines[0]
    const est = estimatePricing({ hosting: 'dedicated', documents: mapshqRun.dataset.documents, monthlySearches: 1_000_000, vectorDims: 0 })
    expect(est.ramGb).toBeGreaterThan(measured.peakRssBytes / 1024 ** 3)
    expect(est.ramGb).toBeLessThan(measured.diskBytes / 1024 ** 3)
    expect(Math.abs(est.diskGb / 2.2 - measured.diskBytes / 1024 ** 3)).toBeLessThan(0.1)
  })

  it('needs the plan with Raft for a Raft quorum, and counts its voters', () => {
    const three = estimatePricing({ hosting: 'dedicated', provider: 'aws', documents: 2_000_000, monthlySearches: 5_000_000, vectorDims: 0, consensus: 'raft', replicas: 2, clusters: 1 })
    expect(three.tier.id).toBe('growth')
    expect(three.nodesPerCluster).toBe(3)
    const five = estimatePricing({ hosting: 'dedicated', provider: 'aws', documents: 2_000_000, monthlySearches: 5_000_000, vectorDims: 0, consensus: 'raft', replicas: 4, clusters: 2 })
    expect(five.totalNodes).toBe(10)
  })

  it('sizes up for vectors', () => {
    const lexical = estimatePricing({ hosting: 'dedicated', documents: 5_000_000, monthlySearches: 1_000_000, vectorDims: 0 })
    const vectors = estimatePricing({ hosting: 'dedicated', documents: 5_000_000, monthlySearches: 1_000_000, vectorDims: 1536 })
    expect(vectors.diskGb).toBeGreaterThan(lexical.diskGb)
    expect(catalog.sizes.findIndex(s => s.id === vectors.size?.id)).toBeGreaterThan(catalog.sizes.findIndex(s => s.id === lexical.size?.id))
  })
})

describe('plan cards', () => {
  it('show every pool tier, at the price billing charges', () => {
    const tiers = Object.values(searchhq.pool.tiers)
    expect(planCards.map(card => card.id)).toEqual(tiers.map(tier => tier.id))
    expect(planCards.map(card => card.limits.find(limit => limit.label === 'Projects')?.value)).toEqual(tiers.map(tier => String(tier.maxProjects)))
    expect(planCards.map(card => card.price)).toEqual(tiers.map(tier => `$${tier.monthlyCents / 100}`))
    for (const card of planCards)
      expect(card.includes.length, card.id).toBeGreaterThan(0)
  })

  it('mark paid plans as coming soon while they cannot be bought', () => {
    for (const card of planCards.slice(1))
      expect(card.badge, card.id).toBe(searchhq.pool.paidTiersEnabled ? null : 'Coming soon')
  })
})
