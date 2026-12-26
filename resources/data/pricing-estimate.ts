/**
 * The pricing estimator, shared by the pricing page's browser script and the
 * server. It imports nothing: the catalog it prices against is built on the
 * server from config/searchhq.ts (resources/data/pricing.ts) and handed to the
 * page, so the browser bundle never carries the config file itself.
 *
 * It charges what billing charges (app/Billing/billing.ts):
 * - a pool plan's monthly fee, plus its overage in started blocks of 100,000
 *   searches past the included allowance;
 * - a dedicated cluster's hourly fee per node, for every hour of the month.
 * The cloud bill for a dedicated cluster is the provider's, paid to them.
 */

export interface PricingTier {
  id: string
  name: string
  comingSoon: boolean
  monthlyCents: number
  includedSearches: number
  maxProjects: number
  maxDocuments: number
  maxCollections: number
  searchesPerSecond: number
  overageCentsPer100k: number
  allowOverage: boolean
  features: string[]
}

export interface PricingSize {
  id: string
  label: string
  vcpus: number
  memoryGb: number
  storageGb: number
  hourlyCents: number
  /** The most documents the estimator puts on one node of this size. */
  maxDocs: number
}

export interface PricingProvider {
  id: string
  name: string
  shortName: string
  instances: Record<string, { type: string, monthlyUsd: number }>
}

export interface PricingCatalog {
  tiers: PricingTier[]
  sizes: PricingSize[]
  providers: PricingProvider[]
  maxReplicas: number
  hoursPerMonth: number
  paidTiersEnabled: boolean
}

export type Hosting = 'pool' | 'dedicated'
export type Consensus = 'single-writer' | 'raft'
export type VectorDims = 0 | 128 | 768 | 1536

export interface EstimateInput {
  hosting: Hosting
  documents: number
  monthlySearches: number
  vectorDims: VectorDims
  /** Dedicated only. */
  provider?: string
  consensus?: Consensus
  /** Read replicas for single-writer; 4 or more means five Raft voters, fewer means three. */
  replicas?: number
  clusters?: number
}

export interface Estimate {
  hosting: Hosting
  /** False when no plan holds the workload on the shared pool, or no node size on a dedicated cluster. */
  fits: boolean
  tier: PricingTier
  planCents: number
  overageSearches: number
  overageCents: number
  clusterFeeCents: number
  /** Paid to the cloud provider, not to SearchHQ. */
  cloudUsd: number
  /** What SearchHQ bills each month. */
  searchhqCents: number
  totalUsd: number
  size: PricingSize | null
  provider: PricingProvider | null
  instanceType: string | null
  clusters: number
  nodesPerCluster: number
  totalNodes: number
  diskGb: number
  ramGb: number
  notes: string[]
}

const BLOCK = 100_000

export function formatCompact(n: number): string {
  if (n >= 1_000_000) {
    const m = n / 1_000_000
    return `${Number.isInteger(m) ? m : m.toFixed(1)}M`
  }
  if (n >= 1_000)
    return `${Math.round(n / 1_000)}k`
  return String(n)
}

/** The stops of the calculator's two sliders. */
export const docSteps = [10_000, 50_000, 250_000, 1_000_000, 5_000_000, 10_000_000, 25_000_000, 50_000_000, 100_000_000]
export const searchSteps = [10_000, 50_000, 250_000, 1_000_000, 2_500_000, 5_000_000, 10_000_000, 25_000_000, 100_000_000]
/** Where the sliders start: 250,000 documents and a million searches a month. */
export const startSteps = { documents: 2, searches: 3 }

/** Cents as dollars: whole dollars when whole, else two places. */
export function formatCents(cents: number): string {
  const dollars = cents / 100
  return `$${Number.isInteger(dollars) ? dollars.toLocaleString('en-US') : dollars.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function overageFor(tier: PricingTier, searches: number): { searches: number, cents: number } {
  const over = Math.max(0, searches - tier.includedSearches)
  return { searches: over, cents: Math.ceil(over / BLOCK) * tier.overageCentsPer100k }
}

/** The cheapest plan that holds the workload on the shared pool, or null. */
export function cheapestPoolTier(catalog: PricingCatalog, documents: number, searches: number): PricingTier | null {
  let best: { tier: PricingTier, cents: number } | null = null
  for (const tier of catalog.tiers) {
    if (documents > tier.maxDocuments)
      continue
    if (!tier.allowOverage && searches > tier.includedSearches)
      continue
    const cents = tier.monthlyCents + overageFor(tier, searches).cents
    if (!best || cents < best.cents)
      best = { tier, cents }
  }
  return best?.tier ?? null
}

/** The cheapest plan that includes every feature named. */
export function cheapestTierWith(catalog: PricingCatalog, features: string[]): PricingTier {
  return catalog.tiers.find(tier => features.every(feature => tier.features.includes(feature))) ?? catalog.tiers[catalog.tiers.length - 1]!
}

export function estimatePricing(input: EstimateInput, catalog: PricingCatalog): Estimate {
  const docs = Math.max(1_000, Math.round(input.documents))
  const searches = Math.max(0, Math.round(input.monthlySearches))

  // A lexical document as in the recorded MapsHQ run (resources/data/benchmarks.ts:
  // 2.4 GB for 15.2 million streets), plus an int8-quantized HNSW vector
  // (~1.45 B a dimension + 96 B a document).
  const lexicalBytes = 172
  const vectorBytes = input.vectorDims > 0 ? Math.round(input.vectorDims * 1.45) + 96 : 0
  const rawIndexGb = (docs * (lexicalBytes + vectorBytes)) / (1024 ** 3)
  // 2.2x disk headroom: a new release builds beside the live segments and WAL.
  const diskGb = Number(Math.max(0.2, rawIndexGb * 2.2).toFixed(2))
  // Room for most of the index to stay in the system's file cache: 61% of it on
  // top of 0.29 GB. It is what that run held before zig-search let go of files it
  // is done with. It holds less now, but searches are as fast only from the cache.
  const ramGb = Number(Math.max(0.5, rawIndexGb * 0.61 + 0.29).toFixed(1))
  const footprint = { diskGb, ramGb }

  if (input.hosting === 'pool') {
    const tier = cheapestPoolTier(catalog, docs, searches)
    if (!tier) {
      const largest = catalog.tiers[catalog.tiers.length - 1]!
      return {
        hosting: 'pool',
        fits: false,
        tier: largest,
        planCents: largest.monthlyCents,
        overageSearches: 0,
        overageCents: 0,
        clusterFeeCents: 0,
        cloudUsd: 0,
        searchhqCents: largest.monthlyCents,
        totalUsd: largest.monthlyCents / 100,
        size: null,
        provider: null,
        instanceType: null,
        clusters: 0,
        nodesPerCluster: 0,
        totalNodes: 0,
        ...footprint,
        notes: [`The shared pool holds up to ${formatCompact(largest.maxDocuments)} documents on ${largest.name}. Run more on a dedicated cluster.`],
      }
    }
    const overage = overageFor(tier, searches)
    const searchhqCents = tier.monthlyCents + overage.cents
    const notes: string[] = []
    if (tier.monthlyCents === 0)
      notes.push('Free never bills you, whatever you search.')
    if (overage.searches > 0)
      notes.push(`${formatCompact(overage.searches)} searches past the ${formatCompact(tier.includedSearches)} included, at ${formatCents(tier.overageCentsPer100k)} per 100,000.`)
    return {
      hosting: 'pool',
      fits: true,
      tier,
      planCents: tier.monthlyCents,
      overageSearches: overage.searches,
      overageCents: overage.cents,
      clusterFeeCents: 0,
      cloudUsd: 0,
      searchhqCents,
      totalUsd: searchhqCents / 100,
      size: null,
      provider: null,
      instanceType: null,
      clusters: 0,
      nodesPerCluster: 0,
      totalNodes: 0,
      ...footprint,
      notes,
    }
  }

  const consensus: Consensus = input.consensus === 'raft' ? 'raft' : 'single-writer'
  const replicas = Math.max(0, Math.min(catalog.maxReplicas, Math.round(input.replicas ?? 0)))
  const nodesPerCluster = consensus === 'raft' ? (replicas >= 4 ? 5 : 3) : 1 + replicas
  const clusters = Math.max(1, Math.min(10, Math.round(input.clusters ?? 1)))
  const totalNodes = clusters * nodesPerCluster

  const requiredQps = searches / (30 * 24 * 3600)
  const fitting = catalog.sizes.find(s =>
    s.maxDocs >= docs
    && s.storageGb * 0.8 >= diskGb
    && s.memoryGb * 0.75 >= ramGb
    && s.vcpus * 400 >= requiredQps,
  )
  const size = fitting ?? catalog.sizes[catalog.sizes.length - 1]!
  const provider = catalog.providers.find(p => p.id === input.provider) ?? catalog.providers[0]!
  const instance = provider.instances[size.id]!

  const tier = cheapestTierWith(catalog, consensus === 'raft' ? ['byoc_clusters', 'raft_quorum'] : ['byoc_clusters'])
  const clusterFeeCents = size.hourlyCents * totalNodes * catalog.hoursPerMonth
  const cloudUsd = instance.monthlyUsd * totalNodes
  const searchhqCents = tier.monthlyCents + clusterFeeCents

  return {
    hosting: 'dedicated',
    fits: fitting !== undefined,
    tier,
    planCents: tier.monthlyCents,
    overageSearches: 0,
    overageCents: 0,
    clusterFeeCents,
    cloudUsd,
    searchhqCents,
    totalUsd: searchhqCents / 100 + cloudUsd,
    size,
    provider,
    instanceType: instance.type,
    clusters,
    nodesPerCluster,
    totalNodes,
    ...footprint,
    notes: [
      ...(fitting ? [] : [`This is more than one ${size.label} node holds, so the figures here are too low. Split the data over several clusters, or ask us.`]),
      `Dedicated clusters need ${tier.name} or higher${consensus === 'raft' ? ' for a Raft quorum' : ''}.`,
      `${totalNodes} node${totalNodes === 1 ? '' : 's'} at ${formatCents(size.hourlyCents)} an hour each, billed by SearchHQ for the hours they run.`,
      `${provider.shortName} bills you directly for the servers, about $${cloudUsd.toLocaleString('en-US')} a month, with no SearchHQ markup. Disks and traffic are extra.`,
    ],
  }
}
