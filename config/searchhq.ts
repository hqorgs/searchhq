/**
 * SearchHQ's own settings: the rules for API keys, shared-pool tiers,
 * dedicated cluster sizes/regions, and what each team role may do.
 * Read as `config.searchhq`.
 */
/**
 * What a plan unlocks, cumulatively: each tier has every feature of the tiers
 * below it. `config/saas.ts` lists these on each plan, and the `plan:<feature>`
 * route middleware (app/Middleware/Plan.ts) enforces them.
 *
 * - `byoc_clusters`: create, resize and replace dedicated clusters.
 * - `spend_caps`: set a monthly spend cap (only a plan with overage can spend).
 * - `raft_quorum`: multi-writer Raft clusters.
 * - `audit_log`: the team audit log, on every plan.
 */
const FREE_FEATURES = ['shared_pool', 'native_api', 'typesense_api', 'meilisearch_api', 'vectors', 'stemming', 'audit_log'] as const
const STARTER_FEATURES = [...FREE_FEATURES, 'byoc_clusters', 'spend_caps'] as const
const GROWTH_FEATURES = [...STARTER_FEATURES, 'raft_quorum'] as const
const SCALE_FEATURES = [...GROWTH_FEATURES, 'priority_support'] as const

/** Every feature a plan can include. */
export type PlanFeature = typeof SCALE_FEATURES[number]

/** Hetzner's US locations still sell the older AMD servers, and none of the newer. */
const HETZNER_US = {
  's-2vcpu-4gb': { type: 'cpx21', volumeType: 'nvme-xfs', iops: undefined, throughputMbps: undefined, nvmeDevice: '/dev/sdb', monthlyUsd: 35 },
  'm-4vcpu-8gb': { type: 'cpx31', volumeType: 'nvme-xfs', iops: undefined, throughputMbps: undefined, nvmeDevice: '/dev/sdb', monthlyUsd: 67 },
  'l-8vcpu-16gb': { type: 'cpx41', volumeType: 'nvme-xfs', iops: undefined, throughputMbps: undefined, nvmeDevice: '/dev/sdb', monthlyUsd: 129 },
  'xl-16vcpu-32gb': { type: 'cpx51', volumeType: 'nvme-xfs', iops: undefined, throughputMbps: undefined, nvmeDevice: '/dev/sdb', monthlyUsd: 255 },
}

/**
 * `monthlyUsd` is one server for 730 hours at the provider's on-demand
 * price in its cheapest region here; disks and traffic are extra. `azs` are
 * the zones nodes can be spread over: one entry where the provider offers
 * no choice within a region. Checked 2026-12-23 against:
 * - AWS: the price feed behind aws.amazon.com/ec2/pricing/on-demand
 * - Google Cloud: cloud.google.com/products/compute/pricing/general-purpose
 * - DigitalOcean: digitalocean.com/pricing/droplets
 * - Hetzner: hetzner.com/cloud/regular-performance, in euros without VAT,
 *   converted at 1.0678 USD
 */
const clusterProviders = [
  {
    id: 'aws' as const,
    shortName: 'AWS',
    name: 'AWS (Graviton ARM64)',
    arch: 'arm64' as const,
    sshStrategy: 'aws-ssm' as const,
    snapshotStore: 'Amazon S3 (AES256)',
    regions: [
      { id: 'us-east-1', label: 'N. Virginia (us-east-1)', azs: ['us-east-1a', 'us-east-1b', 'us-east-1c'] },
      { id: 'us-west-2', label: 'Oregon (us-west-2)', azs: ['us-west-2a', 'us-west-2b', 'us-west-2c'] },
      { id: 'eu-central-1', label: 'Frankfurt (eu-central-1)', azs: ['eu-central-1a', 'eu-central-1b', 'eu-central-1c'] },
      { id: 'ap-southeast-1', label: 'Singapore (ap-southeast-1)', azs: ['ap-southeast-1a', 'ap-southeast-1b', 'ap-southeast-1c'] },
    ],
    instances: {
      's-2vcpu-4gb': { type: 't4g.medium', volumeType: 'gp3', iops: 3000, throughputMbps: 250, nvmeDevice: '/dev/nvme1n1', monthlyUsd: 25 },
      'm-4vcpu-8gb': { type: 'c7g.xlarge', volumeType: 'gp3', iops: 4000, throughputMbps: 350, nvmeDevice: '/dev/nvme1n1', monthlyUsd: 106 },
      'l-8vcpu-16gb': { type: 'c7g.2xlarge', volumeType: 'gp3', iops: 6000, throughputMbps: 500, nvmeDevice: '/dev/nvme1n1', monthlyUsd: 212 },
      'xl-16vcpu-32gb': { type: 'c7g.4xlarge', volumeType: 'gp3', iops: 8000, throughputMbps: 750, nvmeDevice: '/dev/nvme1n1', monthlyUsd: 423 },
    },
  },
  {
    id: 'hetzner' as const,
    shortName: 'Hetzner',
    name: 'Hetzner Cloud (NVMe)',
    arch: 'x86_64' as const,
    sshStrategy: 'bastion-cidr' as const,
    snapshotStore: 'Hetzner Object Storage',
    regions: [
      // Hetzner lists none of its current AMD servers there, so no new cluster can use it.
      { id: 'fsn1', label: 'Falkenstein, DE (fsn1)', azs: ['fsn1'], orderable: false },
      { id: 'nbg1', label: 'Nuremberg, DE (nbg1)', azs: ['nbg1'] },
      { id: 'hel1', label: 'Helsinki, FI (hel1)', azs: ['hel1'] },
      { id: 'ash', label: 'Ashburn, VA (ash)', azs: ['ash'], instances: HETZNER_US },
      { id: 'hil', label: 'Hillsboro, OR (hil)', azs: ['hil'], instances: HETZNER_US },
    ],
    instances: {
      's-2vcpu-4gb': { type: 'cpx22', volumeType: 'nvme-xfs', iops: undefined, throughputMbps: undefined, nvmeDevice: '/dev/sdb', monthlyUsd: 21 },
      'm-4vcpu-8gb': { type: 'cpx32', volumeType: 'nvme-xfs', iops: undefined, throughputMbps: undefined, nvmeDevice: '/dev/sdb', monthlyUsd: 38 },
      'l-8vcpu-16gb': { type: 'cpx42', volumeType: 'nvme-xfs', iops: undefined, throughputMbps: undefined, nvmeDevice: '/dev/sdb', monthlyUsd: 75 },
      'xl-16vcpu-32gb': { type: 'cpx62', volumeType: 'nvme-xfs', iops: undefined, throughputMbps: undefined, nvmeDevice: '/dev/sdb', monthlyUsd: 139 },
    },
  },
  {
    id: 'gcp' as const,
    shortName: 'GCP',
    name: 'Google Cloud Platform',
    arch: 'x86_64' as const,
    sshStrategy: 'bastion-cidr' as const,
    snapshotStore: 'Google Cloud Storage',
    regions: [
      { id: 'us-central1', label: 'Iowa (us-central1)', azs: ['us-central1-a', 'us-central1-b', 'us-central1-c'] },
      { id: 'us-east1', label: 'South Carolina (us-east1)', azs: ['us-east1-b', 'us-east1-c', 'us-east1-d'] },
      { id: 'europe-west3', label: 'Frankfurt (europe-west3)', azs: ['europe-west3-a', 'europe-west3-b', 'europe-west3-c'] },
      { id: 'asia-southeast1', label: 'Singapore (asia-southeast1)', azs: ['asia-southeast1-a', 'asia-southeast1-b', 'asia-southeast1-c'] },
    ],
    instances: {
      's-2vcpu-4gb': { type: 'n4-highcpu-2', volumeType: 'hyperdisk-balanced', iops: 3000, throughputMbps: 140, nvmeDevice: '/dev/nvme0n2', monthlyUsd: 56 },
      'm-4vcpu-8gb': { type: 'n4-highcpu-4', volumeType: 'hyperdisk-balanced', iops: 4500, throughputMbps: 350, nvmeDevice: '/dev/nvme0n2', monthlyUsd: 112 },
      'l-8vcpu-16gb': { type: 'n4-highcpu-8', volumeType: 'hyperdisk-balanced', iops: 6000, throughputMbps: 500, nvmeDevice: '/dev/nvme0n2', monthlyUsd: 224 },
      'xl-16vcpu-32gb': { type: 'n4-highcpu-16', volumeType: 'hyperdisk-balanced', iops: 8000, throughputMbps: 750, nvmeDevice: '/dev/nvme0n2', monthlyUsd: 447 },
    },
  },
  {
    id: 'digitalocean' as const,
    shortName: 'DigitalOcean',
    name: 'DigitalOcean',
    arch: 'x86_64' as const,
    sshStrategy: 'bastion-cidr' as const,
    snapshotStore: 'DigitalOcean Spaces',
    regions: [
      { id: 'nyc3', label: 'New York 3 (nyc3)', azs: ['nyc3'] },
      { id: 'sfo3', label: 'San Francisco 3 (sfo3)', azs: ['sfo3'] },
      { id: 'fra1', label: 'Frankfurt 1 (fra1)', azs: ['fra1'] },
      { id: 'ams3', label: 'Amsterdam 3 (ams3)', azs: ['ams3'] },
      { id: 'sgp1', label: 'Singapore 1 (sgp1)', azs: ['sgp1'] },
    ],
    instances: {
      's-2vcpu-4gb': { type: 's-2vcpu-4gb-amd', volumeType: 'nvme-xfs', iops: undefined, throughputMbps: undefined, nvmeDevice: '/dev/disk/by-id/scsi-0DO_Volume_zig_search_data', monthlyUsd: 28 },
      'm-4vcpu-8gb': { type: 's-4vcpu-8gb-amd', volumeType: 'nvme-xfs', iops: undefined, throughputMbps: undefined, nvmeDevice: '/dev/disk/by-id/scsi-0DO_Volume_zig_search_data', monthlyUsd: 56 },
      'l-8vcpu-16gb': { type: 's-8vcpu-16gb-amd', volumeType: 'nvme-xfs', iops: undefined, throughputMbps: undefined, nvmeDevice: '/dev/disk/by-id/scsi-0DO_Volume_zig_search_data', monthlyUsd: 112 },
      'xl-16vcpu-32gb': { type: 'c2-16vcpu-32gb', volumeType: 'nvme-xfs', iops: undefined, throughputMbps: undefined, nvmeDevice: '/dev/disk/by-id/scsi-0DO_Volume_zig_search_data', monthlyUsd: 376 },
    },
  },
]

const searchhq = {
  keys: {
    /** The overlap a rotation gets when it names none. */
    rotationOverlapSeconds: 24 * 60 * 60,
    /** The overlaps a member may choose when rotating: none, an hour, a day, a week. */
    rotationOverlapChoices: [0, 60 * 60, 24 * 60 * 60, 7 * 24 * 60 * 60],
    /** Active keys per project, a bound on abuse rather than a plan limit. */
    maxPerProject: 50,
    /** Collection patterns one key may be limited to. */
    maxCollectionsPerKey: 20,
  },

  /**
   * Shared multi-tenant zig-search pool connection and default plan quotas.
   * When `url` is unset (local dev without a running node, or unit tests),
   * `app/Support/zigSearchPool.ts` falls back to an in-process pool adapter
   * unless pointed at a live zig-search server via `configurePoolRuntime`.
   */
  pool: {
    url: process.env.ZIG_SEARCH_POOL_URL || '',
    adminKey: process.env.ZIG_SEARCH_POOL_ADMIN_KEY || '',
    /** Where the pool's host keeps that key instead, made there by scripts/pool/provision.sh. */
    adminKeyFile: process.env.ZIG_SEARCH_POOL_ADMIN_KEY_FILE || '',
    /** The pool's data directory when it is on this host, for the disk alert in RecordServiceHealth. */
    dataPath: process.env.ZIG_SEARCH_POOL_DATA_PATH || '',
    /** The file its nightly backup touches when it has succeeded (scripts/pool/backup.sh). */
    backupStamp: process.env.ZIG_SEARCH_POOL_BACKUP_STAMP || '',
    /** The file the HQ host's nightly upload writes once the database and that copy are both in S3. */
    offsiteStamp: process.env.SEARCHHQ_OFFSITE_BACKUP_STAMP || '',
    /** The file scripts/pool/restore-drill.sh has touched each week the database's copy there could be restored. */
    restoreStamp: process.env.SEARCHHQ_RESTORE_STAMP || '',
    /**
     * Whether the pool refuses a key used from an origin, or an address, it is
     * not limited to. A limit it cannot hold is not offered. Addresses need a
     * proxy in front that passes on the visitor's and not Cloudflare's: ts-cloud
     * sets that up on rpx 0.11.68 or later. Behind an older one, a key limited
     * to an address is refused everywhere.
     */
    enforcesKeyLimits: { origins: true, ips: true },
    /**
     * Whether paid tiers can be bought. This alone closes sales again: teams that
     * pay keep their plan, and can still move down or cancel.
     */
    paidTiersEnabled: true,
    stemmingLanguages: [
      { id: 'none', label: 'None (exact token matching)' },
      { id: 'en', label: 'English (Porter2 / Snowball)' },
      { id: 'fr', label: 'French' },
      { id: 'de', label: 'German' },
      { id: 'es', label: 'Spanish' },
      { id: 'pt', label: 'Portuguese' },
      { id: 'it', label: 'Italian' },
      { id: 'nl', label: 'Dutch' },
    ],
    /** Ops hears about it when a namespace's searches could not be read for this long. */
    meteringAlertAfterSeconds: 1800,
    tiers: {
      free: {
        id: 'free',
        name: 'Free',
        comingSoon: false,
        monthlyCents: 0,
        maxProjects: 3,
        maxCollections: 5,
        maxDocuments: 50_000,
        searchesPerSecond: 10,
        includedSearches: 50_000,
        overageCentsPer100k: 0,
        allowOverage: false,
        features: FREE_FEATURES as readonly PlanFeature[],
      },
      starter: {
        id: 'starter',
        name: 'Pool Starter',
        comingSoon: true,
        monthlyCents: 2900,
        maxProjects: 10,
        maxCollections: 25,
        maxDocuments: 1_000_000,
        searchesPerSecond: 100,
        includedSearches: 1_000_000,
        overageCentsPer100k: 150,
        allowOverage: true,
        features: STARTER_FEATURES as readonly PlanFeature[],
      },
      growth: {
        id: 'growth',
        name: 'Pool Growth',
        comingSoon: true,
        monthlyCents: 9900,
        maxProjects: 50,
        maxCollections: 100,
        maxDocuments: 10_000_000,
        searchesPerSecond: 500,
        includedSearches: 5_000_000,
        overageCentsPer100k: 100,
        allowOverage: true,
        features: GROWTH_FEATURES as readonly PlanFeature[],
      },
      scale: {
        id: 'scale',
        name: 'Pool Scale',
        comingSoon: true,
        monthlyCents: 29900,
        maxProjects: 200,
        maxCollections: 500,
        maxDocuments: 50_000_000,
        searchesPerSecond: 2_000,
        includedSearches: 25_000_000,
        overageCentsPer100k: 60,
        allowOverage: true,
        features: SCALE_FEATURES as readonly PlanFeature[],
      },
    },
  },

  /**
   * Dedicated BYOC zig-search cluster catalog (ts-cloud multi-cloud managed service).
   */
  clusters: {
    domain: 'clusters.searchhq.org',
    /** The private network a plan lays out: each node's address counts up from `firstHost`. */
    network: { cidr: '10.42.0.0/16', firstHost: 10, enginePort: 8108 },
    // Every engine release a cluster can run, oldest first.
    versions: ['0.1.0', '0.1.1'],
    defaultProvider: 'aws' as const,
    maxReplicas: 5,
    // Live (not deleted) dedicated clusters one team may have at a time.
    maxPerTeam: 10,
    consensusModes: [
      { id: 'single-writer' as const, label: 'Single-writer + read replicas', description: 'One primary writer with immutable segment-shipping read replicas.' },
      { id: 'raft' as const, label: 'Multi-writer Raft quorum (3 or 5 nodes, experimental)', description: 'Not yet for data you cannot rebuild. Multi-AZ Raft consensus with automatic leader election, transparent follower write forwarding, and crash-safe log replication.' },
    ],
    providers: clusterProviders,
    sizes: [
      { id: 's-2vcpu-4gb', label: 'Small (2 vCPU · 4 GB RAM · 80 GB NVMe)', vcpus: 2, memoryMb: 4096, storageGb: 80, hourlyCents: 10, memoryHigh: '2.6G', memoryMax: '3G', cacheMb: 128 },
      { id: 'm-4vcpu-8gb', label: 'Medium (4 vCPU · 8 GB RAM · 160 GB NVMe)', vcpus: 4, memoryMb: 8192, storageGb: 160, hourlyCents: 22, memoryHigh: '5.5G', memoryMax: '6G', cacheMb: 256 },
      { id: 'l-8vcpu-16gb', label: 'Large (8 vCPU · 16 GB RAM · 240 GB NVMe)', vcpus: 8, memoryMb: 16384, storageGb: 240, hourlyCents: 45, memoryHigh: '11G', memoryMax: '12G', cacheMb: 512 },
      { id: 'xl-16vcpu-32gb', label: 'XL (16 vCPU · 32 GB RAM · 360 GB NVMe)', vcpus: 16, memoryMb: 32768, storageGb: 360, hourlyCents: 90, memoryHigh: '24G', memoryMax: '26G', cacheMb: 1024 },
    ],
    /** Every provider's regions in one list, for choosing one. */
    regions: clusterProviders.flatMap(provider => provider.regions.map(region => ({
      id: region.id,
      provider: provider.id,
      label: `${provider.shortName} · ${region.label}`,
      orderable: !('orderable' in region) || region.orderable,
    }))),
  },

  /** Where /privacy and /terms tell people to write. Unset, they name no address. */
  contactEmail: process.env.SEARCHHQ_CONTACT_EMAIL || '',

  ops: {
    alertEmail: process.env.SEARCHHQ_OPS_EMAIL || 'ops@searchhq.org',
  },

  /**
   * What each team role may do. The API checks every request against this
   * matrix (`teamCan` in app/Support/team-permissions.ts); the dashboard reads
   * it through `GET /api/team` to show only the controls a role holds.
   */
  teamPermissions: {
    // Projects and everything in them but their keys: collections, search settings, analytics, clusters.
    'projects.view': ['owner', 'admin', 'member', 'viewer'],
    'keys.view': ['owner', 'admin', 'member', 'viewer'],
    'keys.manage': ['owner', 'admin', 'member'],
    'projects.manage': ['owner', 'admin', 'member'],
    // For good, with every document. Archiving is `projects.manage`.
    'projects.delete': ['owner', 'admin'],
    'clusters.manage': ['owner', 'admin'],
    'members.manage': ['owner', 'admin'],
    'settings.manage': ['owner', 'admin'],
    'audit.view': ['owner', 'admin'],
    'billing.view': ['owner', 'admin', 'billing'],
    'billing.manage': ['owner', 'billing'],
  } satisfies Record<string, readonly string[]>,
}

export type SearchhqConfig = typeof searchhq

declare module '@stacksjs/types' {
  interface ConfigNamespaces {
    searchhq: SearchhqConfig
  }
}

export default searchhq
