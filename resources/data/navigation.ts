/**
 * The links the shell components share: the marketing header, the site
 * footer and the dashboard sidebar. The Features menu is not here; it is
 * drawn from resources/data/features.ts.
 */
export interface NavLink {
  label: string
  /** Shown in the header's bar only from 1280 px; narrower, it is behind the menu button. */
  wide?: boolean
  href: string
  /** The pages that mark this link as current, when they are more than its own. */
  section?: string
  icon?: string
  external?: boolean
  /** The permission the page behind it needs (config/searchhq.ts `teamPermissions`). */
  requires?: string
}

export interface NavGroup {
  label: string
  links: NavLink[]
}

export const marketingLinks: NavLink[] = [
  { label: 'Pricing', href: '/pricing' },
  { label: 'Benchmarks', href: '/benchmarks' },
  { label: 'Demo', href: '/demo' },
  { label: 'Docs', href: '/docs' },
  { label: 'Compare', href: '/compare', wide: true },
  { label: 'Migrate', href: '/migrate', wide: true },
]

export const footerGroups: NavGroup[] = [
  {
    label: 'Product',
    links: [
      { label: 'Features', href: '/features' },
      { label: 'Pricing', href: '/pricing' },
      { label: 'Benchmarks', href: '/benchmarks' },
      { label: 'Instant-search demo', href: '/demo' },
      { label: 'Web Components', href: '/features/web-component' },
      { label: 'Documentation', href: '/docs' },
    ],
  },
  {
    label: 'Compare',
    links: [
      { label: 'SearchHQ vs Typesense', href: '/compare/typesense' },
      { label: 'SearchHQ vs Meilisearch', href: '/compare/meilisearch' },
      { label: 'SearchHQ vs Algolia', href: '/compare/algolia' },
      { label: 'Stemming & text analysis', href: '/docs/stemming-and-analysis' },
      { label: 'Clusters with Raft', href: '/docs/raft-and-clustering' },
    ],
  },
  {
    label: 'Migrate & Deploy',
    links: [
      { label: 'Migration guides', href: '/migrate' },
      { label: 'From Typesense', href: '/migrate/typesense' },
      { label: 'From Meilisearch', href: '/migrate/meilisearch' },
      { label: 'From Algolia', href: '/migrate/algolia' },
      { label: 'Clusters in your cloud', href: '/docs/byoc-cloud-provisioning' },
      { label: 'Run it yourself', href: '/docs/pantry-and-cli' },
    ],
  },
]

export const dashboardGroups: NavGroup[] = [
  {
    label: 'Project',
    links: [
      { label: 'Overview', href: '/dashboard', icon: 'i-hugeicons-dashboard-square-01' },
      { label: 'Projects', href: '/dashboard/projects', icon: 'i-hugeicons-folder-01' },
      { label: 'Collections', href: '/dashboard/collections', icon: 'i-hugeicons-database-01' },
      { label: 'Playground', href: '/dashboard/playground', icon: 'i-hugeicons-search-01' },
      { label: 'Relevance', href: '/dashboard/relevance', icon: 'i-hugeicons-sliders-horizontal' },
      { label: 'Aliases & presets', href: '/dashboard/aliases', icon: 'i-hugeicons-exchange-01' },
      { label: 'Analytics', href: '/dashboard/analytics', icon: 'i-hugeicons-chart-line-data-01' },
      { label: 'API keys', href: '/dashboard/keys', icon: 'i-hugeicons-key-01' },
    ],
  },
  {
    label: 'Infrastructure',
    links: [
      { label: 'Clusters', href: '/dashboard/clusters', icon: 'i-hugeicons-server-stack-01' },
      { label: 'Billing', href: '/dashboard/billing', icon: 'i-hugeicons-credit-card', requires: 'billing.view' },
    ],
  },
  {
    label: 'Team',
    links: [
      { label: 'Members', href: '/dashboard/members', icon: 'i-hugeicons-user-group' },
      { label: 'Audit log', href: '/dashboard/audit', icon: 'i-hugeicons-file-validation', requires: 'audit.view' },
      { label: 'Settings', href: '/dashboard/settings', icon: 'i-hugeicons-settings-02' },
    ],
  },
]
