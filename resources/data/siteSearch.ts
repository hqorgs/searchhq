import type { SearchItem } from '../components/elements/search-client'
import { docPages, docSectionId } from './docs'
import { engines } from './engines'
import { features } from './features'

type SiteSearchItem = Pick<SearchItem, 'id' | 'title' | 'subtitle' | 'category' | 'href'> & { keywords: string }

/** What a section says, without the marks around code and links, for finding any word of it. */
const plain = (text: string) => text.replaceAll('`', '').replace(/\[([^\]]+)\]\(\/[^)\s]*\)/g, '$1').replace(/\s+/g, ' ')

/** Every public page, and every section of the docs, as the site's searches list them. */
export const siteSearchItems: SiteSearchItem[] = [
  { id: 'home', title: 'Home', subtitle: 'What SearchHQ is', category: 'Pages', href: '/', keywords: 'landing overview zig-search' },
  { id: 'pricing', title: 'Pricing', subtitle: 'Plans, and what your workload would cost', category: 'Pages', href: '/pricing', keywords: 'cost calculator aws hetzner gcp byoc free plan' },
  { id: 'demo', title: 'Demo', subtitle: 'Search sample documents with prefixes, stemming and typos', category: 'Pages', href: '/demo', keywords: 'playground interactive stemming typo prefix' },
  { id: 'benchmarks', title: 'Benchmarks', subtitle: 'zig-search, Typesense and Meilisearch measured side by side', category: 'Pages', href: '/benchmarks', keywords: 'latency throughput memory speed comparison typesense meilisearch ann hnsw' },
  { id: 'features', title: 'Features', subtitle: 'The engine, its APIs and hosting', category: 'Pages', href: '/features', keywords: 'capabilities architecture diagrams web component' },
  { id: 'docs', title: 'Documentation', subtitle: 'Guides and the API reference', category: 'Docs', href: '/docs', keywords: 'guides api reference quickstart embed widget' },
  { id: 'status', title: 'System status', subtitle: 'Whether SearchHQ is working right now', category: 'Pages', href: '/status', keywords: 'status uptime health operational' },
  ...engines.flatMap(({ id, name, clientWorks }) => [
    { id: `compare-${id}`, title: `SearchHQ and ${name}`, subtitle: `How the two differ, and where ${name} is ahead`, category: 'Compare', href: `/compare/${id}`, keywords: `compare ${id} vs alternative` },
    { id: `migrate-${id}`, title: `Migrate from ${name}`, subtitle: clientWorks ? `Keep your ${name} client and move your data` : 'Move your records with a script and rewrite your search calls', category: 'Migrate', href: `/migrate/${id}`, keywords: `migration switch ${id} script import` },
  ]),
  ...docPages.map(page => ({ id: `doc-${page.slug}`, title: page.title, subtitle: page.summary, category: 'Docs', href: `/docs/${page.slug}`, keywords: `${page.category.toLowerCase()} ${page.slug}` })),
  ...docPages.flatMap(page => page.sections.map(section => ({
    id: `doc-${page.slug}-${docSectionId(section.heading)}`,
    title: section.heading,
    subtitle: page.title,
    category: 'Docs',
    href: `/docs/${page.slug}#${docSectionId(section.heading)}`,
    keywords: plain(`${section.body} ${section.table?.rows.flat().join(' ') ?? ''} ${section.codeLabel ?? ''} ${section.code ?? ''}`),
  }))),
  ...features.map(feature => ({ id: `feat-${feature.slug}`, title: feature.name, subtitle: feature.tagline, category: 'Features', href: `/features/${feature.slug}`, keywords: `${feature.family} ${feature.slug}` })),
]
