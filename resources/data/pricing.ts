/**
 * The pricing page (/pricing).
 *
 * Nothing here is a price anyone can be charged. The plans' shape is decided
 * (a free tier on the shared pool, paid pool tiers, dedicated clusters billed
 * by the hour); the figures and every limit are not. Each figure is a
 * placeholder and the page says so beside it; a limit that has not been set
 * reads "To be announced" instead of a guess. When real prices exist, replace
 * the figures, set `PRICES_ARE_FINAL` and delete the notices with it.
 */

/** False until the prices are real. The page shows its notices while it is. */
export const PRICES_ARE_FINAL = false

export const PLACEHOLDER_LABEL = 'Placeholder, not final'
export const UNSET = 'To be announced'

export interface Plan {
  id: string
  name: string
  /** Where the plan runs. */
  hosting: 'Shared pool' | 'Dedicated cluster'
  summary: string
  /** A placeholder figure, shown with PLACEHOLDER_LABEL beside it. */
  price: string
  /** What the figure is per. */
  per: string
  /** What the plan includes. Limits are UNSET until they are decided. */
  includes: string[]
  limits: { label: string, value: string }[]
  featured?: boolean
  /** True for paid subscription tiers not yet open for purchase. */
  comingSoon?: boolean
}

export const plans: Plan[] = [
  {
    id: 'free',
    name: 'Free',
    hosting: 'Shared pool',
    summary: 'A project on the shared pool, to build against and to run something small.',
    price: '$0',
    per: 'per month',
    includes: [
      'A namespace on the shared pool, created when you sign up',
      'Full-text, vector and hybrid search',
      'The native, Typesense-compatible and Meilisearch-compatible APIs',
      'Admin, search-only and scoped API keys',
    ],
    limits: [
      { label: 'Documents', value: UNSET },
      { label: 'Searches a month', value: UNSET },
      { label: 'Projects', value: UNSET },
    ],
  },
  {
    id: 'pool',
    name: 'Pool',
    hosting: 'Shared pool',
    summary: 'Paid tiers on the shared pool: higher limits, usage past them billed as overage.',
    price: '$29',
    per: 'per month, lowest tier',
    includes: [
      'Everything in Free',
      'Higher document, search and rate limits, by tier',
      'Overage past the tier instead of a hard stop',
      'A spend cap you set',
      'Team roles and the audit log',
    ],
    limits: [
      { label: 'Tiers and their limits', value: UNSET },
      { label: 'Overage rates', value: UNSET },
    ],
    featured: true,
    comingSoon: true,
  },
  {
    id: 'dedicated',
    name: 'Dedicated',
    hosting: 'Dedicated cluster',
    summary: 'Your own machines, in a size and region you choose, billed for the hours they run.',
    price: '$0.10',
    per: 'per hour, smallest size',
    includes: [
      'A cluster nobody else shares',
      'A size and a region you choose, resized later without a rebuild by hand',
      'Read replicas with failover',
      'Snapshots and backups',
      'A status page for the cluster',
    ],
    limits: [
      { label: 'Sizes and hourly rates', value: UNSET },
      { label: 'Regions', value: UNSET },
    ],
    comingSoon: true,
  },
]

export interface PricingQuestion {
  question: string
  answer: string
}

export const pricingQuestions: PricingQuestion[] = [
  {
    question: 'Can I pay for SearchHQ today?',
    answer: 'No. Billing is not built yet and nothing is charged. You can create an account, a team, projects and API keys now; search is switched on for them when the service opens.',
  },
  {
    question: 'Are these the real prices?',
    answer: 'No. The figures on this page are placeholders that show how the plans are shaped. The real prices and every limit are set before launch and will replace them here.',
  },
  {
    question: 'What is the difference between the pool and a dedicated cluster?',
    answer: 'The pool is shared machines: each project gets its own namespace, with quotas and rate limits enforced inside the engine. A dedicated cluster is machines only you use, sized and placed as you choose.',
  },
  {
    question: 'What happens when a paid pool project passes its limits?',
    answer: 'The plan is to bill the extra use as overage, up to a spend cap you set, rather than to stop answering searches. The rates are not set yet.',
  },
  {
    question: 'Can I move from the pool to a dedicated cluster?',
    answer: 'That is the plan: the same APIs and keys on both, so moving is a change of where the project runs, not a change to your code.',
  },
]
