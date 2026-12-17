/**
 * SearchHQ launch pricing & cloud bill estimator.
 *
 * Simple flat monthly subscription (like Laravel Forge / Vapor):
 * start free on our shared pool, or pay a flat monthly fee ($19 Hobby,
 * $29 Pro, $99 Business) and connect your own AWS, Hetzner, Google Cloud
 * or DigitalOcean account. SearchHQ provisions, tunes and manages zig-search
 * directly inside your account while you pay your cloud provider directly
 * with 0% compute markup.
 */

export const PRICES_ARE_FINAL = true

export type PlanId = 'free' | 'hobby' | 'pro' | 'business'
export type CloudProviderId = 'hetzner' | 'aws' | 'gcp' | 'digitalocean'
export type ClusterSizeId = 'small' | 'medium' | 'large' | 'xl'
export type VectorDimsOption = 0 | 128 | 768 | 1536

export interface Plan {
  id: PlanId
  name: string
  hosting: 'Shared pool' | 'Your cloud account'
  summary: string
  price: string
  monthlyUsd: number
  per: string
  badge?: string
  ctaLabel: string
  ctaHref: string
  includes: string[]
  limits: { label: string, value: string }[]
  maxClusters: number | null
  maxSeats: number | null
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
}

export interface CloudProviderSpec {
  id: CloudProviderId
  name: string
  shortName: string
  tagline: string
  regions: string[]
  instances: Record<ClusterSizeId, { type: string, monthlyUsd: number }>
}

export const nodeTiers: NodeTierSpec[] = [
  { id: 'small', label: 'Small · 2–3 vCPU · 4 GB RAM · 80 GB NVMe', vcpus: 2, ramGb: 4, diskGb: 80, maxDocs: 5_000_000 },
  { id: 'medium', label: 'Medium · 4 vCPU · 8 GB RAM · 160 GB NVMe', vcpus: 4, ramGb: 8, diskGb: 160, maxDocs: 18_000_000 },
  { id: 'large', label: 'Large · 8 vCPU · 16 GB RAM · 240 GB NVMe', vcpus: 8, ramGb: 16, diskGb: 240, maxDocs: 45_000_000 },
  { id: 'xl', label: 'XL · 16 vCPU · 32 GB RAM · 360 GB NVMe', vcpus: 16, ramGb: 32, diskGb: 360, maxDocs: 120_000_000 },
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
    summary: 'Start searching in seconds on our shared pool — no cloud account or credit card required.',
    price: '$0',
    monthlyUsd: 0,
    per: 'forever',
    badge: 'Live today',
    ctaLabel: 'Start free',
    ctaHref: '/register',
    maxClusters: 0,
    maxSeats: 1,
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
    id: 'hobby',
    name: 'Hobby',
    hosting: 'Your cloud account',
    summary: 'Connect your own AWS, Hetzner, GCP or DigitalOcean account. We provision and tune zig-search for you.',
    price: '$19',
    monthlyUsd: 19,
    per: '/ month + your cloud bill',
    badge: 'Solo & side projects',
    ctaLabel: 'Start with Hobby',
    ctaHref: '/register?plan=hobby',
    maxClusters: 2,
    maxSeats: 1,
    includes: [
      'Connect AWS, Hetzner, Google Cloud or DigitalOcean (0% markup)',
      'Automated ts-cloud provisioning, NVMe & mmap kernel tuning, TLS and DNS',
      'Zero-downtime atomic alias swaps & automated S3/GCS/Spaces snapshots',
      'You pay your cloud provider directly — your cloud credits apply',
    ],
    limits: [
      { label: 'Clusters', value: 'Up to 2 clusters' },
      { label: 'Cloud markup', value: '0% (direct bill)' },
      { label: 'Team seats', value: '1 member' },
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    hosting: 'Your cloud account',
    summary: 'Unlimited clusters, read replicas and team access provisioned inside your own cloud account.',
    price: '$29',
    monthlyUsd: 29,
    per: '/ month + your cloud bill',
    badge: 'Most popular',
    ctaLabel: 'Start with Pro',
    ctaHref: '/register?plan=pro',
    maxClusters: null,
    maxSeats: 10,
    featured: true,
    includes: [
      'Unlimited clusters and segment-shipping read replicas across any cloud',
      'Automated HA failover, rolling zig-search upgrades and ops alerts',
      'Up to 10 team members with RBAC roles, audit log and query analytics',
      'Hybrid vector (int8 HNSW) tuning, synonyms and curation studio',
    ],
    limits: [
      { label: 'Clusters & replicas', value: 'Unlimited' },
      { label: 'Cloud markup', value: '0% (direct bill)' },
      { label: 'Team seats', value: 'Up to 10 members' },
    ],
  },
  {
    id: 'business',
    name: 'Business',
    hosting: 'Your cloud account',
    summary: 'For teams that need unlimited seats, private VPC peering, custom IAM boundaries and priority support.',
    price: '$99',
    monthlyUsd: 99,
    per: '/ month + your cloud bill',
    badge: 'Teams & compliance',
    ctaLabel: 'Start with Business',
    ctaHref: '/register?plan=business',
    maxClusters: null,
    maxSeats: null,
    includes: [
      'Everything in Pro with unlimited team seats and projects',
      'Private VPC peering, least-privilege IAM boundaries and SSO-ready audit exports',
      'Custom snapshot retention policies and automated restore drills',
      'Priority Slack & email support directly with SearchHQ engineers',
    ],
    limits: [
      { label: 'Clusters & replicas', value: 'Unlimited' },
      { label: 'Team seats', value: 'Unlimited' },
      { label: 'Support & networking', value: 'Private VPC · Priority SLA' },
    ],
  },
]

export interface CalculatorInput {
  plan: PlanId
  provider: CloudProviderId
  documents: number
  monthlySearches: number
  vectorDims: VectorDimsOption
  clusters: number
  replicas: number
}

export interface CalculatorEstimate {
  planId: PlanId
  planName: string
  isFreePool: boolean
  estimatedDiskGb: number
  estimatedRamGb: number
  recommendedSize: NodeTierSpec
  instanceType: string
  clusters: number
  nodesPerCluster: number
  totalNodes: number
  searchhqMonthlyUsd: number
  cloudComputeMonthlyUsd: number
  totalMonthlyUsd: number
  hourlyUsd: number
  inMemoryComparableRamGb: number
  notes: string[]
}

/**
 * Estimate SearchHQ flat subscription + direct cloud provider compute cost.
 * Follows the Laravel Forge / Vapor model: flat monthly platform plan plus
 * your own cloud bill at 0% markup.
 */
export function estimatePricing(input: CalculatorInput): CalculatorEstimate {
  const docs = Math.max(10_000, input.documents)
  const searches = Math.max(10_000, input.monthlySearches)
  const requestedClusters = Math.max(1, Math.min(10, Math.round(input.clusters || 1)))
  const replicas = Math.max(0, Math.min(3, Math.round(input.replicas || 0)))

  // zig-search on-disk footprint: ~120 B/doc lexical + int8 quantized HNSW vector (~dims * 1.45 + 96 B/doc)
  const lexicalBytesPerDoc = 120
  const vectorBytesPerDoc = input.vectorDims > 0 ? Math.round(input.vectorDims * 1.45) + 96 : 0
  const rawIndexGb = ((docs * (lexicalBytesPerDoc + vectorBytesPerDoc)) / (1024 ** 3))
  // Keep 2.2x headroom on disk for atomic blue/green swaps beside live segments + WAL
  const estimatedDiskGb = Number(Math.max(0.2, rawIndexGb * 2.2).toFixed(2))
  // Resident memory is OS page cache for hot blocks (~38% of index + 0.35 GB base runtime)
  const estimatedRamGb = Number(Math.max(0.5, rawIndexGb * 0.38 + 0.35).toFixed(1))
  // Comparable in-memory engine needs ~3.5x index size (heap + live rebuild headroom)
  const inMemoryComparableRamGb = Math.max(2, Math.ceil(rawIndexGb * 3.5 + 1.5))

  const requiredQps = searches / (30 * 24 * 3600)
  const recommendedSize = nodeTiers.find(t =>
    t.maxDocs >= docs
    && t.diskGb * 0.8 >= estimatedDiskGb
    && t.ramGb * 0.75 >= estimatedRamGb
    && (t.vcpus * 400 >= requiredQps),
  ) ?? nodeTiers[nodeTiers.length - 1]!

  if (input.plan === 'free' && docs <= 100_000 && searches <= 100_000 && requestedClusters === 1 && replicas === 0) {
    return {
      planId: 'free',
      planName: 'Free',
      isFreePool: true,
      estimatedDiskGb,
      estimatedRamGb,
      recommendedSize,
      instanceType: 'SearchHQ Shared Pool · 100k docs · 10 req/s',
      clusters: 1,
      nodesPerCluster: 1,
      totalNodes: 1,
      searchhqMonthlyUsd: 0,
      cloudComputeMonthlyUsd: 0,
      totalMonthlyUsd: 0,
      hourlyUsd: 0,
      inMemoryComparableRamGb,
      notes: [
        'Runs instantly on the SearchHQ shared pool with zero cloud account setup.',
        'Upgrade to Hobby ($19/mo) or Pro ($29/mo) whenever you want dedicated nodes in your own cloud.',
      ],
    }
  }

  // Pick the selected paid plan, auto-bumping Free -> Hobby/Pro if workload exceeds Free or Hobby cluster limits
  let effectivePlanId: PlanId = input.plan === 'free' ? 'hobby' : input.plan
  if (effectivePlanId === 'hobby' && (requestedClusters > 2 || replicas > 1))
    effectivePlanId = 'pro'

  const plan = plans.find(p => p.id === effectivePlanId) ?? plans[2]!
  const provider = cloudProviders.find(p => p.id === input.provider) ?? cloudProviders[0]!
  const inst = provider.instances[recommendedSize.id]
  const nodesPerCluster = 1 + replicas
  const totalNodes = requestedClusters * nodesPerCluster
  const cloudComputeMonthlyUsd = inst.monthlyUsd * totalNodes
  const searchhqMonthlyUsd = plan.monthlyUsd
  const totalMonthlyUsd = searchhqMonthlyUsd + cloudComputeMonthlyUsd

  return {
    planId: plan.id,
    planName: plan.name,
    isFreePool: false,
    estimatedDiskGb,
    estimatedRamGb,
    recommendedSize,
    instanceType: `${provider.shortName} ${inst.type}`,
    clusters: requestedClusters,
    nodesPerCluster,
    totalNodes,
    searchhqMonthlyUsd,
    cloudComputeMonthlyUsd,
    totalMonthlyUsd,
    hourlyUsd: Number((totalMonthlyUsd / 730).toFixed(3)),
    inMemoryComparableRamGb,
    notes: [
      `SearchHQ ${plan.name} is a flat $${searchhqMonthlyUsd}/mo subscription — no per-query fees or compute markup.`,
      `Your ${provider.name} account is billed ~$${cloudComputeMonthlyUsd}/mo directly (${totalNodes} × ${inst.type}).`,
    ],
  }
}

export interface PricingQuestion {
  question: string
  answer: string
}

export const pricingQuestions: PricingQuestion[] = [
  {
    question: 'How does the flat monthly subscription + own cloud account model work?',
    answer: 'Just like Laravel Forge or Laravel Vapor. You pay SearchHQ a flat monthly subscription ($19 Hobby, $29 Pro, or $99 Business) for the control plane, dashboard, automated provisioning, tuning, backups, and upgrades. You connect your own AWS, Hetzner, Google Cloud, or DigitalOcean account via a scoped IAM role or API token, and pay your cloud provider directly for the instances you run with 0% markup.',
  },
  {
    question: 'Do you charge per cluster, per replica, or per million searches?',
    answer: 'No. Your SearchHQ subscription is a flat monthly fee. On Pro ($29/mo) and Business ($99/mo), you can provision unlimited clusters and read replicas across your connected cloud accounts without SearchHQ taxing your traffic or compute.',
  },
  {
    question: 'Why does zig-search cost so much less to run in my AWS or Hetzner account?',
    answer: 'zig-search stores immutable segments on NVMe and uses the OS page cache instead of pinning the entire index in heap RAM. Because new releases build beside live segments on disk rather than doubling heap usage, 15.5M records fit comfortably on a single 8 GB node — saving 60–80% on your cloud bill compared to in-memory engines.',
  },
  {
    question: 'Can I use my existing AWS Activate, Google Cloud, or startup credits?',
    answer: 'Yes. Because every instance, NVMe volume, and snapshot bucket lives inside your own cloud account, your cloud credits, savings plans, and enterprise discounts cover 100% of your compute and storage bill.',
  },
  {
    question: 'Can I start on the Free tier without connecting a cloud account?',
    answer: 'Yes. Sign up and get an instant isolated namespace on our shared pool (100,000 docs and 100,000 searches/month free forever). When you are ready to deploy into AWS, Hetzner, GCP, or DigitalOcean, switching takes a host and key swap — the API is identical.',
  },
]
