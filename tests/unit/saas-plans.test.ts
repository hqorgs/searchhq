import { describe, expect, it } from 'bun:test'
import { stripeUnitAmount } from '@stacksjs/payments/billable/setup-products'
import { validateSaasPlans } from '@stacksjs/payments/entitlements'
import saas from '../../config/saas'
import searchhq from '../../config/searchhq'

const tiers = Object.values(searchhq.pool.tiers)
const plans = saas.plans ?? []

describe('config/saas.ts plans', () => {
  it('passes the payments package\'s own checks', () => {
    expect(() => validateSaasPlans(plans)).not.toThrow()
  })

  it('has one plan per pool tier, with the tier\'s numbers', () => {
    expect(plans.map(plan => plan.key)).toEqual(tiers.map(tier => tier.id))
    for (const tier of tiers) {
      const plan = plans.find(p => p.key === tier.id)!
      expect(plan.limits).toMatchObject({ searches: tier.includedSearches, documents: tier.maxDocuments, collections: tier.maxCollections })
      expect(plan.features).toEqual([...tier.features])
      if (tier.monthlyCents === 0) {
        expect(plan.free).toBe(true)
        expect(plan.pricing).toEqual([])
        expect(plan.limits?.dedicated_cents).toBe(0)
        continue
      }
      const monthly = plan.pricing.find(p => p.key === `searchhq_${tier.id}_monthly`)!
      expect(monthly.price).toBe(tier.monthlyCents)
      // The overage price is per search: the tier's per-100k rate over 100,000.
      const overage = plan.pricing.find(p => p.key === plan.overage?.searches?.priceKey)!
      expect(overage.price * 100_000).toBeCloseTo(tier.overageCentsPer100k, 9)
      expect(overage.meter).toBe(plan.overage?.searches?.meter)
    }
  })

  it('prices every amount in a form Stripe accepts', () => {
    for (const pricing of plans.flatMap(plan => plan.pricing))
      expect(() => stripeUnitAmount(pricing.price)).not.toThrow()
    expect(stripeUnitAmount(0.0015)).toEqual({ unit_amount_decimal: '0.0015' })
  })

  it('declares every meter a plan limits usage of, and a Stripe meter for each billed one', () => {
    expect(saas.meters).toEqual(['searches', 'dedicated_cents'])
    for (const plan of plans.filter(p => !p.free)) {
      const metered = plan.pricing.filter(p => p.meter).map(p => p.meter)
      expect(metered).toEqual(['searchhq_searches', 'searchhq_dedicated_cents'])
    }
  })

  it('names each invoice line for what it charges', () => {
    for (const plan of plans.filter(p => !p.free))
      expect(plan.pricing.map(p => p.productName ?? plan.productName)).toEqual([plan.productName, 'SearchHQ extra searches', 'SearchHQ dedicated clusters'])
  })

  it('makes features cumulative, with the audit log on every plan', () => {
    for (let i = 1; i < tiers.length; i++) {
      for (const feature of tiers[i - 1]!.features)
        expect(tiers[i]!.features).toContain(feature)
    }
    for (const tier of tiers)
      expect(tier.features).toContain('audit_log')
    expect(searchhq.pool.tiers.free.features).not.toContain('byoc_clusters')
    expect(searchhq.pool.tiers.starter.features).not.toContain('raft_quorum')
  })

  it('lists a Stripe product for every paid plan, named as the plan is', () => {
    expect(saas.products?.map(product => product.name)).toEqual(plans.filter(p => !p.free).map(p => p.productName))
  })
})
