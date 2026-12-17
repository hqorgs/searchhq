import { describe, expect, it } from 'bun:test'
import { BYOC_PRIMARY_FEE_USD, BYOC_REPLICA_FEE_USD, estimatePricing } from '../../resources/data/pricing'

describe('pricing calculator (BYOC, Dedicated Managed, Shared Pool)', () => {
  it('fits small projects on the $0 Free shared pool tier', () => {
    const res = estimatePricing({
      mode: 'pool',
      provider: 'hetzner',
      documents: 80_000,
      monthlySearches: 80_000,
      vectorDims: 0,
      replicas: 0,
    })
    expect(res.poolTierName).toBe('Free')
    expect(res.totalMonthlyUsd).toBe(0)
    expect(res.overageMonthlyUsd).toBe(0)
  })

  it('calculates BYOC Hetzner and AWS with 0% compute markup and replica fees', () => {
    const hetzner = estimatePricing({
      mode: 'byoc',
      provider: 'hetzner',
      documents: 15_500_000,
      monthlySearches: 10_000_000,
      vectorDims: 0,
      replicas: 1,
    })
    expect(hetzner.recommendedSize.id).toBe('medium')
    expect(hetzner.nodes).toBe(2)
    expect(hetzner.cloudComputeMonthlyUsd).toBe(34) // 2 × $17 cpx31
    expect(hetzner.searchhqFeeMonthlyUsd).toBe(BYOC_PRIMARY_FEE_USD + BYOC_REPLICA_FEE_USD)
    expect(hetzner.totalMonthlyUsd).toBe(34 + BYOC_PRIMARY_FEE_USD + BYOC_REPLICA_FEE_USD)
    expect(hetzner.estimatedRamGb).toBeLessThan(hetzner.inMemoryComparableRamGb)

    const aws = estimatePricing({
      mode: 'byoc',
      provider: 'aws',
      documents: 15_500_000,
      monthlySearches: 10_000_000,
      vectorDims: 0,
      replicas: 0,
    })
    expect(aws.cloudComputeMonthlyUsd).toBe(72)
    expect(aws.searchhqFeeMonthlyUsd).toBe(BYOC_PRIMARY_FEE_USD)
    expect(aws.totalMonthlyUsd).toBe(72 + BYOC_PRIMARY_FEE_USD)
  })

  it('scales node sizing when high-dimensional vectors are enabled', () => {
    const noVec = estimatePricing({
      mode: 'dedicated',
      provider: 'hetzner',
      documents: 5_000_000,
      monthlySearches: 2_000_000,
      vectorDims: 0,
      replicas: 0,
    })
    const withVec = estimatePricing({
      mode: 'dedicated',
      provider: 'hetzner',
      documents: 5_000_000,
      monthlySearches: 2_000_000,
      vectorDims: 1536,
      replicas: 0,
    })
    expect(withVec.estimatedDiskGb).toBeGreaterThan(noVec.estimatedDiskGb)
    expect(withVec.totalMonthlyUsd).toBeGreaterThan(noVec.totalMonthlyUsd)
  })
})
