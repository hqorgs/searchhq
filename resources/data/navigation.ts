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
  icon?: string
  external?: boolean
}

export interface NavGroup {
  label: string
  links: NavLink[]
}

export const marketingLinks: NavLink[] = [
  { label: 'Pricing', href: '/pricing' },
  { label: 'vs Typesense', href: '/compare/typesense' },
  { label: 'vs Meilisearch', href: '/compare/meilisearch' },
  { label: 'Migrate', href: '/migrate', wide: true },
]

export const footerGroups: NavGroup[] = [
  {
    label: 'Product',
    links: [
      { label: 'Features', href: '/features' },
      { label: 'Pricing', href: '/pricing' },
      { label: 'Typesense-compatible API', href: '/features/typesense-api' },
      { label: 'Meilisearch-compatible API', href: '/features/meilisearch-api' },
    ],
  },
  {
    label: 'Compare',
    links: [
      { label: 'SearchHQ and Typesense', href: '/compare/typesense' },
      { label: 'SearchHQ and Meilisearch', href: '/compare/meilisearch' },
    ],
  },
  {
    label: 'Migrate',
    links: [
      { label: 'Migration guides', href: '/migrate' },
      { label: 'From Typesense', href: '/migrate/typesense' },
      { label: 'From Meilisearch', href: '/migrate/meilisearch' },
    ],
  },
]

export const dashboardGroups: NavGroup[] = [
  {
    label: 'Project',
    links: [
      { label: 'Overview', href: '/dashboard', icon: 'i-hugeicons-dashboard-square-01' },
      { label: 'Projects', href: '/dashboard/projects', icon: 'i-hugeicons-folder-01' },
      { label: 'API keys', href: '/dashboard/keys', icon: 'i-hugeicons-key-01' },
    ],
  },
  {
    label: 'Team',
    links: [
      { label: 'Members', href: '/dashboard/members', icon: 'i-hugeicons-user-group' },
      { label: 'Audit log', href: '/dashboard/audit', icon: 'i-hugeicons-file-validation' },
      { label: 'Settings', href: '/dashboard/settings', icon: 'i-hugeicons-settings-02' },
    ],
  },
]
