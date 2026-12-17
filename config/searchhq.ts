/**
 * SearchHQ's own settings: the rules for API keys, shared-pool tiers,
 * dedicated cluster sizes/regions, and what each team role may do.
 * Read as `config.searchhq`.
 */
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
    /** Paid shared-pool subscription tiers stay gated until launch pricing & Stripe products are live. */
    paidTiersEnabled: false,
    tiers: {
      free: {
        id: 'free',
        name: 'Free',
        comingSoon: false,
        monthlyCents: 0,
        maxCollections: 5,
        maxDocuments: 50_000,
        searchesPerSecond: 10,
        includedSearches: 50_000,
        overageCentsPer100k: 0,
        allowOverage: false,
      },
      starter: {
        id: 'starter',
        name: 'Pool Starter',
        comingSoon: true,
        monthlyCents: 2900,
        maxCollections: 25,
        maxDocuments: 1_000_000,
        searchesPerSecond: 100,
        includedSearches: 1_000_000,
        overageCentsPer100k: 150,
        allowOverage: true,
      },
      growth: {
        id: 'growth',
        name: 'Pool Growth',
        comingSoon: true,
        monthlyCents: 9900,
        maxCollections: 100,
        maxDocuments: 10_000_000,
        searchesPerSecond: 500,
        includedSearches: 5_000_000,
        overageCentsPer100k: 100,
        allowOverage: true,
      },
      scale: {
        id: 'scale',
        name: 'Pool Scale',
        comingSoon: true,
        monthlyCents: 29900,
        maxCollections: 500,
        maxDocuments: 50_000_000,
        searchesPerSecond: 2_000,
        includedSearches: 25_000_000,
        overageCentsPer100k: 60,
        allowOverage: true,
      },
    },
  },

  /**
   * Dedicated zig-search cluster catalog (ts-cloud managed service).
   */
  clusters: {
    domain: 'clusters.searchhq.org',
    defaultVersion: 'latest',
    maxReplicas: 5,
    sizes: [
      { id: 's-2vcpu-4gb', label: 'Small (2 vCPU · 4 GB RAM · 80 GB NVMe)', vcpus: 2, memoryMb: 4096, storageGb: 80, hourlyCents: 10, providerType: 'cpx21' },
      { id: 'm-4vcpu-8gb', label: 'Medium (4 vCPU · 8 GB RAM · 160 GB NVMe)', vcpus: 4, memoryMb: 8192, storageGb: 160, hourlyCents: 22, providerType: 'cpx31' },
      { id: 'l-8vcpu-16gb', label: 'Large (8 vCPU · 16 GB RAM · 240 GB NVMe)', vcpus: 8, memoryMb: 16384, storageGb: 240, hourlyCents: 45, providerType: 'cpx41' },
      { id: 'xl-16vcpu-32gb', label: 'XL (16 vCPU · 32 GB RAM · 360 GB NVMe)', vcpus: 16, memoryMb: 32768, storageGb: 360, hourlyCents: 90, providerType: 'cpx51' },
    ],
    regions: [
      { id: 'fsn1', label: 'Falkenstein, DE (EU Central)' },
      { id: 'nbg1', label: 'Nuremberg, DE (EU Central)' },
      { id: 'hel1', label: 'Helsinki, FI (EU North)' },
      { id: 'ash', label: 'Ashburn, VA (US East)' },
      { id: 'hil', label: 'Hillsboro, OR (US West)' },
    ],
  },

  ops: {
    alertEmail: process.env.SEARCHHQ_OPS_EMAIL || 'ops@searchhq.org',
  },

  desktop: {
    menuBar: {
      enabled: true,
      title: 'SearchHQ',
      statusEndpoint: '/api/desktop/status',
      refreshIntervalSeconds: 30,
      items: [
        { label: 'Cluster Status', screen: 'Status' },
        { label: 'Usage & Quotas', screen: 'Usage' },
        { label: 'Alerts', screen: 'Alerts' },
      ],
    },
  },

  /**
   * What each team role may do. The API checks every request against this
   * matrix (`teamCan` in app/Support/team-permissions.ts); the dashboard reads
   * it through `GET /api/team` to show only the controls a role holds.
   */
  teamPermissions: {
    'keys.view': ['owner', 'admin', 'member', 'viewer'],
    'keys.manage': ['owner', 'admin', 'member'],
    'projects.manage': ['owner', 'admin', 'member'],
    'clusters.manage': ['owner', 'admin'],
    'members.manage': ['owner', 'admin'],
    'audit.view': ['owner', 'admin'],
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
