import { catalog } from './pricing'

/**
 * JSON-LD for search engines (https://schema.org). A page lists what it has in
 * `structuredData`, and resources/partials/head.stx writes it, so it always
 * says what the page itself shows.
 */
export type StructuredData = Record<string, unknown>

/** Questions and answers a page shows, word for word. */
export function faqPage(items: ReadonlyArray<{ question: string, answer: string }>): StructuredData {
  return {
    '@type': 'FAQPage',
    'mainEntity': items.map(item => ({
      '@type': 'Question',
      'name': item.question,
      'acceptedAnswer': { '@type': 'Answer', 'text': item.answer },
    })),
  }
}

/** The path to a page: `[['Features', '/features'], ['Typo tolerance', '/features/typo-tolerance']]`. */
export function breadcrumbs(trail: ReadonlyArray<readonly [name: string, path: string]>): (siteUrl: string) => StructuredData {
  return siteUrl => ({
    '@type': 'BreadcrumbList',
    'itemListElement': trail.map(([name, path], index) => ({ '@type': 'ListItem', 'position': index + 1, 'name': name, 'item': `${siteUrl}${path}` })),
  })
}

/** SearchHQ itself, with an offer for each plan somebody can take today. */
export function softwareApplication(name: string, description: string, url: string): StructuredData {
  return {
    '@type': 'SoftwareApplication',
    name,
    description,
    url,
    'applicationCategory': 'DeveloperApplication',
    'operatingSystem': 'Linux, macOS, Cloud',
    'offers': catalog.tiers.filter(tier => catalog.paidTiersEnabled || !tier.comingSoon).map(tier => ({
      '@type': 'Offer',
      'name': tier.name,
      'price': (tier.monthlyCents / 100).toFixed(2),
      'priceCurrency': 'USD',
    })),
  }
}

/** One JSON-LD document, safe inside a `<script>`: `<` cannot close it. */
export function jsonLdDocument(items: StructuredData[]): string {
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': items }).replace(/</g, '\\u003c')
}
