import { releases } from './changelog'
import { docPages } from './docs'
import { ENGINE_IDS } from './engines'
import { FEATURE_SLUGS } from './features'

/**
 * Every public page made from a dynamic route (`/features/[feature]` and so
 * on). The site finds its fixed pages by itself and cannot guess these, so the
 * sitemap is given them: config/app.ts for the one the site serves, and
 * app/Actions/SitemapAction.ts for the API's.
 */
export const dynamicPages: string[] = [
  ...FEATURE_SLUGS.map(slug => `/features/${slug}`),
  ...docPages.map(doc => `/docs/${doc.slug}`),
  ...ENGINE_IDS.flatMap(id => [`/compare/${id}`, `/migrate/${id}`]),
]

/** Pages with nothing on them yet, which the sitemap leaves out. */
export const emptyPages: string[] = releases().length ? [] : ['/changelog']

/** The public pages with a file of their own under resources/views. */
export const fixedPages: string[] = ['/', '/features', '/pricing', '/benchmarks', '/demo', '/docs', '/compare', '/migrate', '/status', '/privacy', '/terms', '/changelog'].filter(path => !emptyPages.includes(path))
