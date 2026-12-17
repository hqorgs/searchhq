/**
 * SearchHQ launch pricing & BYOC / Managed / Shared Pool calculator model.
 *
 * Customers can run on the shared pool (starting at $0 free), on SearchHQ
 * Managed dedicated NVMe clusters, or Bring Your Own Cloud (BYOC) where
 * SearchHQ provisions and optimizes zig-search straight into their own AWS,
 * Hetzner, Google Cloud or DigitalOcean account with 0% compute markup.
 */

export const PRICES_ARE_FINAL = true

export type HostingMode = 'byoc' | 'dedicated' | 'pool'
export type CloudProviderId = 'hetzner' | 'aws' | 'gcp' | 'digitalocean'
export type ClusterSizeId = 'small' | 'medium' | 'large' | 'xl'
export type VectorDimsOption = 0 | 128 | 768 | 1536

export interface Plan {
  id: 'free' | 'pool' | 'byoc' | 'dedicated'
  name: string
  hosting: 'Shared pool' | 'Your cloud account (BYOC)' | 'SearchHQ managed cluster'
  summary: string
  price: string
  per: string
  badge?: string
  ctaLabel: string
  ctaHref: string
  includes: string[]
  limits: { label: string, value: string }[]
  featured?: boolean
  comingSoon?: boolean
}

export interface NodeTierSpec {
  id: ClusterSizeId
  label: string
  vcpus: number
  ramGb: number
  diskGb: number
  maxDocs: number
  managedMonthlyUsd: number
}

export interface CloudProviderSpec {
  id: CloudProviderId
  name: string
  shortName: string
  tagline: string
  regions: string[]
  instances: Record<ClusterSizeId, { type: string, monthlyUsd: number }>
}

export interface PoolTierPricing {
  id: 'free' | 'starter' | 'growth' | 'scale'
  name: string
  monthlyUsd: number
  maxDocs: number
  includedSearches: number
  overagePer100kUsd: number
  rps: number
}

export const BYOC_PRIMARY_FEE_USD = 39
export const BYOC_REPLICA_FEE_USD = 15

export const nodeTiers: NodeTierSpec[] = [
  { id: 'small', label: 'Small · 2–3 vCPU · 4 GB RAM · 80 GB NVMe', vcpus: 2, ramGb: 4, diskGb: 80, maxDocs: 5_000_000, managedMonthlyUsd: 49 },
  { id: 'medium', label: 'Medium · 4 vCPU · 8 GB RAM · 160 GB NVMe', vcpus: 4, ramGb: 8, diskGb: 160, maxDocs: 18_000_000, managedMonthlyUsd: 109 },
  { id: 'large', label: 'Large · 8 vCPU · 16 GB RAM · 240 GB NVMe', vcpus: 8, ramGb: 16, diskGb: 240, maxDocs: 45_000_000, managedMonthlyUsd: 219 },
  { id: 'xl', label: 'XL · 16 vCPU · 32 GB RAM · 360 GB NVMe', vcpus: 16, ramGb: 32, diskGb: 360, maxDocs: 120_000_000, managedMonthlyUsd: 429 },
]

export const poolTiers: PoolTierPricing[] = [
  { id: 'free', name: 'Free', monthlyUsd: 0, maxDocs: 100_000, includedSearches: 100_000, overagePer100kUsd: 0, rps: 10 },
  { id: 'starter', name: 'Pool Starter', monthlyUsd: 29, maxDocs: 1_000_000, includedSearches: 1_000_000, overagePer100kUsd: 1.5, rps: 100 },
  { id: 'growth', name: 'Pool Growth', monthlyUsd: 99, maxDocs: 10_000_000, includedSearches: 5_000_000, overagePer100kUsd: 1.0, rps: 500 },
  { id: 'scale', name: 'Pool Scale', monthlyUsd: 299, maxDocs: 50_000_000, includedSearches: 25_000_000, overagePer100kUsd: 0.6, rps: 2000 },
]

export const cloudProviders: CloudProviderSpec[] = [
  {
    id: 'hetzner',
    name: 'Hetzner Cloud',
    shortName: 'Hetzner',
    tagline: 'Lowest NVMe compute cost in EU & US',
    regions: ['Falkenstein (fsn1)', 'Nuremberg (nbg1)', 'Helsinki (hel1)', 'Ashburn (ash)', 'Hillsboro (hil)'],
    instances: {
      small: { type: 'cpx21 (3 vCPU · 4 GB · 80 GB NVMe)', monthlyUsd: 9 },
      medium: { type: 'cpx31 (4 vCPU · 8 GB · 160 GB NVMe)', monthlyUsd: 17 },
      large: { type: 'cpx41 (8 vCPU · 16 GB · 240 GB NVMe)', monthlyUsd: 32 },
      xl: { type: 'cpx51 (16 vCPU · 32 GB · 360 GB NVMe)', monthlyUsd: 64 },
    },
  },
  {
    id: 'aws',
    name: 'Amazon Web Services (Graviton)',
    shortName: 'AWS',
    tagline: 'Deploy in your VPC · apply AWS credits & EDP',
    regions: ['us-east-1 (N. Virginia)', 'us-west-2 (Oregon)', 'eu-central-1 (Frankfurt)', 'ap-southeast-1 (Singapore)'],
    instances: {
      small: { type: 't4g.medium + 80 GB gp3', monthlyUsd: 31 },
      medium: { type: 'm7g.large + 160 GB gp3', monthlyUsd: 72 },
      large: { type: 'm7g.xlarge + 240 GB gp3', monthlyUsd: 138 },
      xl: { type: 'm7g.2xlarge + 360 GB gp3', monthlyUsd: 270 },
    },
  },
  {
    id: 'gcp',
    name: 'Google Cloud Platform',
    shortName: 'Google Cloud',
    tagline: 'Private VPC peering · GCS snapshot backups',
    regions: ['us-central1 (Iowa)', 'us-east1 (S. Carolina)', 'europe-west3 (Frankfurt)', 'asia-southeast1 (Singapore)'],
    instances: {
      small: { type: 'e2-standard-2 + 80 GB SSD', monthlyUsd: 58 },
      medium: { type: 'c3-standard-4 + 160 GB SSD', monthlyUsd: 148 },
      large: { type: 'c3-standard-8 + 240 GB SSD', monthlyUsd: 288 },
      xl: { type: 'c3-standard-16 + 360 GB SSD', monthlyUsd: 565 },
    },
  },
  {
    id: 'digitalocean',
    name: 'DigitalOcean',
    shortName: 'DigitalOcean',
    tagline: 'Simple NVMe droplets & Spaces snapshots',
    regions: ['nyc3 (New York)', 'sfo3 (San Francisco)', 'fra1 (Frankfurt)', 'ams3 (Amsterdam)', 'sgp1 (Singapore)'],
    instances: {
      small: { type: 's-2vcpu-4gb-amd (80 GB NVMe)', monthlyUsd: 28 },
      medium: { type: 's-4vcpu-8gb-amd (160 GB NVMe)', monthlyUsd: 56 },
      large: { type: 's-8vcpu-16gb-amd (240 GB NVMe)', monthlyUsd: 112 },
      xl: { type: 'g-8vcpu-32gb (360 GB NVMe)', monthlyUsd: 252 },
    },
  },
]

export const plans: Plan[] = [
  {
    id: 'free',
    name: 'Free',
    hosting: 'Shared pool',
    summary: 'Start building right away with an isolated namespace on the SearchHQ shared pool.',
    price: '$0',
    per: 'forever',
    badge: 'Live today',
    ctaLabel: 'Start free',
    ctaHref: '/register',
    includes: [
      'Instant isolated namespace created at sign-up',
      'Full-text, vector (int8/binary HNSW) and hybrid RRF search',
      'Native, Typesense-compatible and Meilisearch-compatible APIs',
      'Admin, search-only and scoped API keys with rotation',
    ],
    limits: [
      { label: 'Documents', value: '100,000' },
      { label: 'Searches / month', value: '100,000' },
      { label: 'Collections & burst', value: '5 · 10 req/s' },
    ],
  },
  {
    id: 'pool',
    name: 'Shared Pool',
    hosting: 'Shared pool',
    summary: 'Usage-based tiers on our multi-tenant pool with spend caps and zero infrastructure.',
    price: '$29',
    per: 'per month, Starter',
    badge: 'Coming soon',
    ctaLabel: 'Estimate on calculator',
    ctaHref: '#calculator',
    comingSoon: true,
    includes: [
      'Everything in Free with Starter, Growth and Scale tiers',
      'Up to 50M documents and 2,000 req/s burst',
      'Metered overage instead of a hard stop, protected by your spend cap',
      'Team roles, audit log, query analytics and curation studio',
    ],
    limits: [
      { label: 'Included searches', value: '1M – 25M / mo' },
      { label: 'Overage rate', value: '$0.60 – $1.50 / 100k' },
      { label: 'Spend cap', value: 'Configurable' },
    ],
  },
  {
    id: 'byoc',
    name: 'BYOC (Your Cloud)',
    hosting: 'Your cloud account (BYOC)',
    summary: 'Choose AWS, Hetzner, GCP or DigitalOcean. We provision and optimize zig-search directly inside your account.',
    price: '$39',
    per: 'per cluster / mo + $0 markup',
    badge: 'Recommended',
    ctaLabel: 'Calculate BYOC cost',
    ctaHref: '#calculator',
    featured: true,
    includes: [
      '0% compute markup — pay AWS, Hetzner, GCP or DO directly',
      'Data stays inside your own VPC; use your existing cloud credits',
      'Automated NVMe & mmap kernel tuning, TLS, DNS and S3/GCS backups',
      'Zero-downtime blue/green resize and segment-shipping read replicas (+$15/replica)',
    ],
    limits: [
      { label: 'Cloud providers', value: 'AWS · Hetzner · GCP · DO' },
      { label: 'Compute markup', value: '0% (direct bill)' },
      { label: 'Control plane fee', value: '$39/primary · $15/replica' },
    ],
  },
  {
    id: 'dedicated',
    name: 'Dedicated Managed',
    hosting: 'SearchHQ managed cluster',
    summary: 'Single-tenant NVMe machines we host, tune and operate for you on one consolidated bill.',
    price: '$49',
    per: 'per month ($0.068/hr)',
    badge: 'All-inclusive',
    ctaLabel: 'Configure cluster',
    ctaHref: '#calculator',
    includes: [
      'Single-tenant NVMe compute included on one invoice',
      'Zero-downtime resize, rolling upgrades and read replicas',
      'Encrypted S3 snapshots with automated restore drills',
      'Public per-cluster status page and ops alerting',
    ],
    limits: [
      { label: 'Sizes', value: '4 GB – 32 GB RAM NVMe' },
      { label: 'Billing granularity', value: 'Hourly, pro-rated' },
      { label: 'Read replicas', value: 'Up to 5 per cluster' },
    ],
  },
]

export interface CalculatorInput {
  mode: HostingMode
  provider: CloudProviderId
  documents: number
  monthlySearches: number
  vectorDims: VectorDimsOption
  replicas: number
}

export interface CalculatorEstimate {
  mode: HostingMode
  estimatedDiskGb: number
  estimatedRamGb: number
  recommendedSize: NodeTierSpec
  instanceType: string
  nodes: number
  cloudComputeMonthlyUsd: number
  searchhqFeeMonthlyUsd: number
  overageMonthlyUsd: number
  totalMonthlyUsd: number
  hourlyUsd: number
  poolTierName?: string
  inMemoryComparableRamGb: number
  notes: string[]
}

/**
 * Estimate disk, resident page-cache RAM, recommended node tier, and exact
 * monthly/hourly costs across BYOC, Dedicated Managed, and Shared Pool modes.
 */
export function estimatePricing(input: CalculatorInput): CalculatorEstimate {
  const docs = Math.max(10_000, input.documents)
  const searches = Math.max(10_000, input.monthlySearches)
  const replicas = input.mode === 'pool' ? 0 : Math.max(0, Math.min(3, Math.round(input.replicas)))

  // zig-search on-disk footprint: ~120 B/doc lexical + int8 quantized HNSW vector (~dims * 1.45 + 96 B/doc)
  const lexicalBytesPerDoc = 120
  const vectorBytesPerDoc = input.vectorDims > 0 ? Math.round(input.vectorDims * 1.45) + 96 : 0
  const rawIndexGb = ((docs * (lexicalBytesPerDoc + vectorBytesPerDoc)) / (1024 ** 3))
  // Keep 2.2x headroom on disk for atomic blue/green swaps beside live segments + WAL
  const estimatedDiskGb = Number(Math.max(0.2, rawIndexGb * 2.2).toFixed(2))
  // Resident memory is OS page cache for hot blocks (~35% of index + 0.35 GB base runtime)
  const estimatedRamGb = Number(Math.max(0.5, rawIndexGb * 0.38 + 0.35).toFixed(1))
  // Comparable in-memory engine needs ~3.5x index size (heap + live rebuild headroom)
  const inMemoryComparableRamGb = Math.max(2, Math.ceil(rawIndexGb * 3.5 + 1.5))

  // Pick smallest node tier that fits docs, disk, RAM and query volume
  const requiredQps = searches / (30 * 24 * 3600)
  const recommendedSize = nodeTiers.find(t =>
    t.maxDocs >= docs
    && t.diskGb * 0.8 >= estimatedDiskGb
    && t.ramGb * 0.75 >= estimatedRamGb
    && (t.vcpus * 400 >= requiredQps),
  ) ?? nodeTiers[nodeTiers.length - 1]!

  const provider = cloudProviders.find(p => p.id === input.provider) ?? cloudProviders[0]!
  const inst = provider.instances[recommendedSize.id]
  const nodes = 1 + replicas

  if (input.mode === 'pool') {
    const tier = poolTiers.find(t => t.maxDocs >= docs && (t.id !== 'free' || searches <= t.includedSearches)) ?? poolTiers[poolTiers.length - 1]!
    const excessSearches = Math.max(0, searches - tier.includedSearches)
    const overageMonthlyUsd = tier.overagePer100kUsd > 0 && excessSearches > 0
      ? Number((Math.ceil(excessSearches / 100_000) * tier.overagePer100kUsd).toFixed(2))
      : 0
    const totalMonthlyUsd = Number((tier.monthlyUsd + overageMonthlyUsd).toFixed(2))
    return {
      mode: 'pool',
      estimatedDiskGb,
      estimatedRamGb,
      recommendedSize,
      instanceType: `Shared Pool · ${tier.name}`,
      nodes: 1,
      cloudComputeMonthlyUsd: 0,
      searchhqFeeMonthlyUsd: tier.monthlyUsd,
      overageMonthlyUsd,
      totalMonthlyUsd,
      hourlyUsd: Number((totalMonthlyUsd / 730).toFixed(3)),
      poolTierName: tier.name,
      inMemoryComparableRamGb,
      notes: [
        `Includes ${tier.includedSearches.toLocaleString()} searches/mo and up to ${tier.maxDocs.toLocaleString()} docs (${tier.rps} req/s).`,
        'Zero servers to manage — isolated namespace provisioned instantly.',
      ],
    }
  }

  if (input.mode === 'byoc') {
    const cloudComputeMonthlyUsd = inst.monthlyUsd * nodes
    const searchhqFeeMonthlyUsd = BYOC_PRIMARY_FEE_USD + (replicas * BYOC_REPLICA_FEE_USD)
    const totalMonthlyUsd = cloudComputeMonthlyUsd + searchhqFeeMonthlyUsd
    return {
      mode: 'byoc',
      estimatedDiskGb,
      estimatedRamGb,
      recommendedSize,
      instanceType: `${provider.shortName} ${inst.type}`,
      nodes,
      cloudComputeMonthlyUsd,
      searchhqFeeMonthlyUsd,
      overageMonthlyUsd: 0,
      totalMonthlyUsd,
      hourlyUsd: Number((totalMonthlyUsd / 730).toFixed(3)),
      inMemoryComparableRamGb,
      notes: [
        `Compute ($${cloudComputeMonthlyUsd}/mo) is billed directly by ${provider.name} inside your own account with 0% SearchHQ markup.`,
        `SearchHQ management ($${searchhqFeeMonthlyUsd}/mo) covers automated ts-cloud provisioning, NVMe/mmap tuning, TLS, backups and upgrades.`,
      ],
    }
  }

  // Dedicated Managed
  const totalMonthlyUsd = recommendedSize.managedMonthlyUsd * nodes
  return {
    mode: 'dedicated',
    estimatedDiskGb,
    estimatedRamGb,
    recommendedSize,
    instanceType: `SearchHQ Managed ${recommendedSize.id.toUpperCase()} (${recommendedSize.vcpus} vCPU · ${recommendedSize.ramGb} GB · ${recommendedSize.diskGb} GB NVMe)`,
    nodes,
    cloudComputeMonthlyUsd: 0,
    searchhqFeeMonthlyUsd: totalMonthlyUsd,
    overageMonthlyUsd: 0,
    totalMonthlyUsd,
    hourlyUsd: Number((totalMonthlyUsd / 730).toFixed(3)),
    inMemoryComparableRamGb,
    notes: [
      `All-inclusive single invoice for ${nodes} single-tenant NVMe node${nodes === 1 ? '' : 's'} with S3 backups and a dedicated status page.`,
      'Switch to BYOC at any time without changing a line of client code.',
    ],
  }
}

export interface PricingQuestion {
  question: string
  answer: string
}

export const pricingQuestions: PricingQuestion[] = [
  {
    question: 'How does Bring Your Own Cloud (BYOC) provisioning work?',
    answer: 'You grant a scoped IAM role or API token for AWS, Hetzner Cloud, Google Cloud, or DigitalOcean. SearchHQ uses ts-cloud to provision NVMe instances inside your own VPC, tune the kernel for memory-mapped segments, configure Caddy TLS and S3/GCS backups, and manage zero-downtime upgrades. Your data never leaves your account and you pay your cloud provider directly with 0% markup.',
  },
  {
    question: 'Why does zig-search fit on much smaller instances than in-memory search engines?',
    answer: 'zig-search stores immutable segments on NVMe and uses the OS page cache for hot blocks instead of pinning the entire index in heap RAM. Because new releases build beside live segments on disk rather than doubling heap usage, 15M+ records fit comfortably on an 8 GB node.',
  },
  {
    question: 'Can I start on the Free shared pool and move to BYOC or Dedicated later?',
    answer: 'Yes. Every hosting mode speaks the exact same Native, Typesense-compatible, and Meilisearch-compatible APIs. Moving from the Free pool to your own AWS or Hetzner cluster is a host and key change.',
  },
  {
    question: 'Can I use my existing AWS Activate or Google Cloud credits with BYOC?',
    answer: 'Yes. Because instances, NVMe volumes, and backup buckets run inside your own cloud account, your cloud credits, savings plans, and enterprise discounts apply directly to 100% of the compute bill.',
  },
  {
    question: 'What happens if a Shared Pool project exceeds its monthly searches?',
    answer: 'The Free tier stops cleanly at 100,000 searches per month so you are never surprised. Paid Shared Pool tiers bill extra searches as metered overage up to the monthly spend cap you configure.',
  },
]
