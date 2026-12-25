import type { SaasConfig } from '@stacksjs/types'
import { env } from '@stacksjs/env'
import searchhq from './searchhq'

const appName = env.APP_NAME || 'SearchHQ'

/**
 * **SearchHQ SaaS & Payment Configuration**
 *
 * The plans `@stacksjs/payments` reads (`entitlements()`, `limitFor()`,
 * `can()`, `usageMeters()`, and `buddy stripe:setup`), built from the one
 * place each tier is defined: `config/searchhq.ts` `pool.tiers`. Prices,
 * included searches, quotas and features are never typed twice, so the
 * catalog Stripe is set up from cannot drift from what the app enforces.
 *
 * Two kinds of meter name appear here, and they are different on purpose:
 *
 * - **App meters** (`meters`, the keys of `limits` and `overage`) are what the
 *   app records usage under: `searches`, `dedicated_cents`.
 * - **Stripe meters** (`pricing[].meter`, `overage[].meter`) are the event
 *   names of Stripe billing meters, which `buddy stripe:setup` creates:
 *   `searchhq_searches`, `searchhq_dedicated_cents`. They are prefixed because
 *   a Stripe account's meters are shared by every product billed from it.
 */

/** A page of the site in full. `APP_URL` can be a bare host (app/Support/siteUrl.ts reads config, which is not there yet). */
const site = (path: string): string => new URL(path, /^https?:\/\//.test(String(env.APP_URL)) ? String(env.APP_URL) : `https://${env.APP_URL || 'searchhq.org'}`).href

/** Stripe billing meter for shared-pool searches past a plan's allowance. */
const STRIPE_SEARCH_METER = 'searchhq_searches'

/**
 * Stripe billing meter for dedicated cluster usage, reported in cents. Cluster
 * sizes cost different amounts an hour (config/searchhq.ts `clusters.sizes`),
 * which one per-hour price cannot express, so usage is reported as what it
 * cost and priced at one cent per unit.
 */
const STRIPE_DEDICATED_METER = 'searchhq_dedicated_cents'

type Tier = (typeof searchhq.pool.tiers)[keyof typeof searchhq.pool.tiers]

const tiers: Tier[] = Object.values(searchhq.pool.tiers)

const count = (n: number): string => n.toLocaleString('en-US')
const dollars = (cents: number): string => `$${(cents / 100).toFixed(2)}`
const productName = (tier: Tier): string => `${appName} ${tier.name}`

function describe(tier: Tier): string {
  const base = `${count(tier.includedSearches)} searches a month on the shared pool, up to ${count(tier.maxDocuments)} documents in ${count(tier.maxCollections)} collections, ${count(tier.searchesPerSecond)} searches a second`
  if (!tier.allowOverage)
    return `${base}, with Typesense and Meilisearch compatible APIs.`
  return `${base}, then ${dollars(tier.overageCentsPer100k)} per 100,000 searches. Includes dedicated BYOC clusters, billed by the hour.`
}

function plan(tier: Tier): SaasConfig['plans'] extends (infer P)[] | undefined ? P : never {
  const metadata = { tier: tier.id }
  if (tier.monthlyCents === 0) {
    return {
      key: tier.id,
      free: true,
      productName: productName(tier),
      description: describe(tier),
      pricing: [],
      limits: { searches: tier.includedSearches, documents: tier.maxDocuments, collections: tier.maxCollections, dedicated_cents: 0 },
      features: [...tier.features],
      metadata,
    }
  }

  const overagePriceKey = `searchhq_${tier.id}_overage_searches`
  return {
    key: tier.id,
    productName: productName(tier),
    description: describe(tier),
    pricing: [
      { key: `searchhq_${tier.id}_monthly`, price: tier.monthlyCents, interval: 'month', currency: 'usd' },
      // Usage has product names of its own: Stripe prints them on the invoice,
      // where a second line with the plan's name reads like a second plan.
      //
      // Per search, in cents: $1.50 per 100,000 is 0.0015. Stripe takes a
      // fraction of a cent as `unit_amount_decimal`.
      { key: overagePriceKey, price: tier.overageCentsPer100k / 100_000, interval: 'month', currency: 'usd', meter: STRIPE_SEARCH_METER, productName: `${appName} extra searches` },
      { key: `searchhq_${tier.id}_dedicated_usage`, price: 1, interval: 'month', currency: 'usd', meter: STRIPE_DEDICATED_METER, productName: `${appName} dedicated clusters` },
    ],
    // Dedicated usage is unlimited and billed for all of it, so it has no
    // allowance and no overage: its metered price bills every cent reported.
    limits: { searches: tier.includedSearches, documents: tier.maxDocuments, collections: tier.maxCollections, dedicated_cents: null },
    overage: { searches: { meter: STRIPE_SEARCH_METER, priceKey: overagePriceKey } },
    features: [...tier.features],
    metadata,
  }
}

export default {
  billing: {
    owner: 'team',
  },
  meters: ['searches', 'dedicated_cents'],
  plans: tiers.map(plan),
  // Stripe's page for the card, invoices and cancelling; `buddy stripe:setup`
  // makes it. Plans are changed on the billing page, which knows when each starts.
  portal: {
    headline: `${appName} billing`,
    returnUrl: site('/dashboard/billing'),
    privacyPolicyUrl: site('/privacy'),
    termsOfServiceUrl: site('/terms'),
    cancel: 'at_period_end',
    customerUpdate: ['email', 'name', 'address', 'tax_id'],
    subscriptionUpdate: false,
  },
  webhook: {
    endpoint: process.env.SAAS_WEBHOOK_ENDPOINT || '',
    secret: process.env.SAAS_WEBHOOK_SECRET || '',
  },
  currencies: ['usd'],
  coupons: [],
  products: tiers
    .filter(tier => tier.monthlyCents > 0)
    .map(tier => ({ name: productName(tier), description: describe(tier), images: [] })),
} satisfies SaasConfig
