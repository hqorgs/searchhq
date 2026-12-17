import { describe, expect, it } from 'bun:test'
import { estimatePricing } from '../../resources/data/pricing'

describe('pricing calculator (flat SearchHQ plan + direct cloud bill)', () => {
  it('fits small projects on the $0 Free shared pool tier with zero cloud bill', () => {
    const est = estimatePricing({
      plan: 'free',
      provider: 'aws',
      documents: 50_000,
      monthlySearches: 80_000,
      vectorDims: 0,
      clusters: 1,
      replicas: 0,
    })
    expect(est.isFreePool).toBe(true)
    expect(est.planId).toBe('free')
    expect(est.searchhqMonthlyUsd).toBe(0)
    expect(est.cloudComputeMonthlyUsd).toBe(0)
    expect(est.totalMonthlyUsd).toBe(0)
  })

  it('charges a flat SearchHQ plan fee ($19 Hobby / $29 Pro) plus 0% markup direct cloud bill', () => {
    const hetznerPro = estimatePricing({
      plan: 'pro',
      provider: 'hetzner',
      documents: 15_500_000,
      monthlySearches: 10_000_000,
      vectorDims: 0,
      clusters: 1,
      replicas: 1,
    })
    expect(hetznerPro.planId).toBe('pro')
    expect(hetznerPro.recommendedSize.id).toBe('medium')
    expect(hetznerPro.totalNodes).toBe(2)
    expect(hetznerPro.searchhqMonthlyUsd).toBe(29)
    expect(hetznerPro.cloudComputeMonthlyUsd).toBe(34) // 2 × $17 cpx31
    expect(hetznerPro.totalMonthlyUsd).toBe(63)
    expect(hetznerPro.estimatedRamGb).toBeLessThan(hetznerPro.inMemoryComparableRamGb)

    const awsPro = estimatePricing({
      plan: 'pro',
      provider: 'aws',
      documents: 15_500_000,
      monthlySearches: 10_000_000,
      vectorDims: 0,
      clusters: 1,
      replicas: 1,
    })
    expect(awsPro.searchhqMonthlyUsd).toBe(29)
    expect(awsPro.cloudComputeMonthlyUsd).toBe(144) // 2 × $72 m7g.large + 160 GB gp3
    expect(awsPro.totalMonthlyUsd).toBe(173)
  })

  it('auto-upgrades Hobby to Pro when cluster count exceeds Hobby limit and keeps fee flat across clusters', () => {
    const multiCluster = estimatePricing({
      plan: 'hobby',
      provider: 'hetzner',
      documents: 2_000_000,
      monthlySearches: 5_000_000,
      vectorDims: 0,
      clusters: 3,
      replicas: 1,
    })
    expect(multiCluster.planId).toBe('pro')
    expect(multiCluster.searchhqMonthlyUsd).toBe(29) // flat $29 for all 3 clusters + replicas!
    expect(multiCluster.totalNodes).toBe(6)
    expect(multiCluster.cloudComputeMonthlyUsd).toBe(54) // 6 × $9 cpx21
    expect(multiCluster.totalMonthlyUsd).toBe(83)
  })

  it('scales node sizing when high-dimensional vectors are enabled', () => {
    const lexicalOnly = estimatePricing({
      plan: 'hobby',
      provider: 'aws',
      documents: 5_000_000,
      monthlySearches: 2_000_000,
      vectorDims: 0,
      clusters: 1,
      replicas: 0,
    })
    const withVectors = estimatePricing({
      plan: 'hobby',
      provider: 'aws',
      documents: 5_000_000,
      monthlySearches: 2_000_000,
      vectorDims: 1536,
      clusters: 1,
      replicas: 0,
    })
    expect(withVectors.estimatedDiskGb).toBeGreaterThan(lexicalOnly.estimatedDiskGb)
    expect(withVectors.cloudComputeMonthlyUsd).toBeGreaterThan(lexicalOnly.cloudComputeMonthlyUsd)
    expect(withVectors.searchhqMonthlyUsd).toBe(19)
  })
})
