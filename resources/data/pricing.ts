/**
 * What the pricing page shows, built from the one place prices are defined:
 * config/searchhq.ts. The plans are its `pool.tiers` (the same tiers
 * config/saas.ts gives Stripe and billing charges), and the dedicated cluster
 * rates are its `clusters.sizes` and provider instances. Nothing here states a
 * price of its own, so the page cannot advertise a plan billing does not have.
 *
 * The estimator itself is resources/data/pricing-estimate.ts, which the page's
 * browser script shares.
 */

import type { PlanFeature } from '../../config/searchhq'
import type { Estimate, EstimateInput, PricingCatalog, PricingTier } from './pricing-estimate'
import searchhq from '../../config/searchhq'
import { estimatePricing as estimateWith, formatCents } from './pricing-estimate'

export type { Estimate, EstimateInput, PricingCatalog, PricingTier }

const count = (n: number): string => n.toLocaleString('en-US')
/** A rate in cents, always to the cent: $1.00 beside $1.50, not $1. */
const rate = (cents: number): string => `$${(cents / 100).toFixed(2)}`
/** A monthly figure, to the dollar. */
const monthly = (cents: number): string => `$${Math.round(cents / 100).toLocaleString('en-US')}`

/** The most documents the estimator puts on one node of each size. */
const SIZE_MAX_DOCS: Record<string, number> = {
  's-2vcpu-4gb': 5_000_000,
  'm-4vcpu-8gb': 18_000_000,
  'l-8vcpu-16gb': 45_000_000,
  'xl-16vcpu-32gb': 120_000_000,
}

const PROVIDER_SHORT_NAMES: Record<string, string> = {
  aws: 'AWS',
  hetzner: 'Hetzner',
  gcp: 'Google Cloud',
  digitalocean: 'DigitalOcean',
}

/** Billing charges a cluster's hourly rate for every hour; a month is ~730 hours. */
export const HOURS_PER_MONTH = 730

/** The providers as a phrase: "AWS, Hetzner, Google Cloud or DigitalOcean". */
export function providerList(): string {
  const names = catalog.providers.map(provider => provider.shortName)
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}` : names.join('')
}

export const catalog: PricingCatalog = {
  tiers: Object.values(searchhq.pool.tiers).map(tier => ({
    id: tier.id,
    name: tier.name,
    comingSoon: tier.comingSoon,
    monthlyCents: tier.monthlyCents,
    includedSearches: tier.includedSearches,
    maxProjects: tier.maxProjects,
    maxDocuments: tier.maxDocuments,
    maxCollections: tier.maxCollections,
    searchesPerSecond: tier.searchesPerSecond,
    overageCentsPer100k: tier.overageCentsPer100k,
    allowOverage: tier.allowOverage,
    features: [...tier.features],
  })),
  sizes: searchhq.clusters.sizes.map(size => ({
    id: size.id,
    label: size.label,
    vcpus: size.vcpus,
    memoryGb: size.memoryMb / 1024,
    storageGb: size.storageGb,
    hourlyCents: size.hourlyCents,
    maxDocs: SIZE_MAX_DOCS[size.id] ?? 5_000_000,
  })),
  providers: searchhq.clusters.providers.map(provider => ({
    id: provider.id,
    name: provider.name,
    shortName: PROVIDER_SHORT_NAMES[provider.id] ?? provider.name,
    instances: Object.fromEntries(Object.entries(provider.instances).map(([size, instance]) => [size, { type: instance.type, monthlyUsd: instance.monthlyUsd }])),
  })),
  maxReplicas: searchhq.clusters.maxReplicas,
  hoursPerMonth: HOURS_PER_MONTH,
  paidTiersEnabled: searchhq.pool.paidTiersEnabled,
}

/** Price a workload against the live catalog. */
export function estimatePricing(input: EstimateInput): Estimate {
  return estimateWith(input, catalog)
}

const stemmingLanguages = searchhq.pool.stemmingLanguages.filter(language => language.id !== 'none').length

/** How each plan feature reads on a plan card. A new feature fails typecheck until it has copy. */
export const FEATURE_COPY: Record<PlanFeature, string> = {
  shared_pool: 'An isolated namespace on the shared pool, live at sign-up',
  native_api: 'Native search API and @searchhq/elements',
  typesense_api: 'Typesense compatible API',
  meilisearch_api: 'Meilisearch compatible API',
  vectors: 'Vector and hybrid search',
  stemming: `Stemming in ${stemmingLanguages} languages`,
  audit_log: 'Team audit log',
  byoc_clusters: 'Dedicated clusters in your own AWS, Hetzner, Google Cloud or DigitalOcean account',
  spend_caps: 'A monthly spend cap, with alerts as you near it',
  raft_quorum: 'Multi-writer Raft clusters across zones (experimental)',
  priority_support: 'Priority support',
}

export interface PlanCard {
  id: string
  name: string
  price: string
  per: string
  badge: string | null
  summary: string
  ctaLabel: string
  ctaHref: string
  limits: { label: string, value: string }[]
  /** The plan below, when this card lists only what it adds. */
  everythingIn: string | null
  includes: string[]
}

function summaryFor(tier: PricingTier): string {
  if (tier.monthlyCents === 0)
    return 'Everything you need to build and launch search, on the shared pool. No credit card.'
  if (tier.features.includes('priority_support'))
    return 'High-volume search with the largest allowance and priority support.'
  if (tier.features.includes('raft_quorum'))
    return 'More searches, documents and projects.'
  return 'Pay for what you search past the allowance, and run dedicated clusters in your own cloud.'
}

export const planCards: PlanCard[] = catalog.tiers.map((tier, index) => {
  const previous = index > 0 ? catalog.tiers[index - 1]! : null
  const isFree = tier.monthlyCents === 0
  const waiting = tier.comingSoon && !catalog.paidTiersEnabled
  return {
    id: tier.id,
    name: tier.name,
    price: formatCents(tier.monthlyCents),
    per: isFree ? 'a month, forever' : 'a month',
    badge: isFree ? 'Live today' : waiting ? 'Coming soon' : null,
    summary: summaryFor(tier),
    ctaLabel: isFree ? 'Start free' : waiting ? 'Start free, upgrade at launch' : `Start with ${tier.name}`,
    ctaHref: '/register',
    limits: [
      { label: 'Searches a month', value: count(tier.includedSearches) },
      { label: 'Past the allowance', value: tier.allowOverage ? `${rate(tier.overageCentsPer100k)} per 100k` : 'Never billed' },
      { label: 'Projects', value: count(tier.maxProjects) },
      { label: 'Documents a project', value: count(tier.maxDocuments) },
      { label: 'Collections a project', value: count(tier.maxCollections) },
      { label: 'Searches a second', value: count(tier.searchesPerSecond) },
    ],
    everythingIn: previous?.name ?? null,
    includes: tier.features
      .filter(feature => !previous?.features.includes(feature))
      .map(feature => FEATURE_COPY[feature as PlanFeature] ?? feature),
  }
})

export interface ClusterRateRow {
  id: string
  label: string
  hourly: string
  monthly: string
  cloud: { provider: string, type: string, monthly: string }[]
}

/** One row per cluster size: SearchHQ's fee per node, and each provider's own bill per node. */
export const clusterRates: ClusterRateRow[] = catalog.sizes.map(size => ({
  id: size.id,
  label: size.label,
  hourly: rate(size.hourlyCents),
  monthly: monthly(size.hourlyCents * HOURS_PER_MONTH),
  cloud: catalog.providers.map(provider => ({
    provider: provider.shortName,
    type: provider.instances[size.id]?.type ?? '',
    monthly: `$${(provider.instances[size.id]?.monthlyUsd ?? 0).toLocaleString('en-US')}`,
  })),
}))

const free = catalog.tiers[0]!
const firstPaid = catalog.tiers.find(tier => tier.monthlyCents > 0)!
const clusterTier = catalog.tiers.find(tier => tier.features.includes('byoc_clusters'))!
const raftTier = catalog.tiers.find(tier => tier.features.includes('raft_quorum'))!
const cheapestNode = catalog.sizes[0]!

export interface PricingQuestion {
  question: string
  answer: string
}

export const pricingQuestions: PricingQuestion[] = [
  {
    question: 'What does the Free plan include?',
    answer: `${count(free.includedSearches)} searches a month and up to ${count(free.maxProjects)} projects on the shared pool. Each project has room for ${count(free.maxDocuments)} documents in ${count(free.maxCollections)} collections, and ${count(free.searchesPerSecond)} searches a second, with every API. No credit card, and it never bills you. The engine holds you to the documents, collections and searches a second. We email your team at 80% and 100% of the month's searches; past that, searching in the dashboard stops until the month resets, and your API searches keep working.`,
  },
  {
    question: 'What happens when a paid plan goes past its searches?',
    answer: `Searching keeps working, and each started block of 100,000 searches past the allowance is billed at your plan's rate, from ${rate(firstPaid.overageCentsPer100k)} on ${firstPaid.name}. Set a monthly spend cap in Billing and we email your team at 80% and 100% of it, and searching in the dashboard stops there. API searches go straight to the engine, so they keep working and are billed.`,
  },
  {
    question: 'How are dedicated clusters billed?',
    answer: `They run in your own AWS, Hetzner, Google Cloud or DigitalOcean account and need ${clusterTier.name} or higher (${raftTier.name} for an experimental Raft cluster). Today SearchHQ plans the cluster, down to the machines, commands and permissions, and you run the plan. SearchHQ bills a fee per node for each hour it runs, from ${rate(cheapestNode.hourlyCents)} an hour for the smallest size. Your provider bills you for the servers directly, with no SearchHQ markup, so your cloud credits and discounts apply.`,
  },
  {
    question: 'When can I buy a paid plan?',
    answer: catalog.paidTiersEnabled
      ? 'Now, on the Billing page. The first month costs only the part that is left of it. A larger plan starts at once and you pay the difference for the rest of the month; a smaller one, or cancelling, starts with the next month.'
      : 'Paid plans open soon. Start on Free today and switch in Billing when they launch; your namespace, data and keys stay as they are.',
  },
  {
    question: 'Can I move from the shared pool to a dedicated cluster later?',
    answer: 'Yes. The shared pool and a dedicated cluster serve the same API, so your app moves by changing its host and key.',
  },
]
