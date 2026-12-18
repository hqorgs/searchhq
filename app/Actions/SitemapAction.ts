import { Action } from '@stacksjs/actions/runtime'
import { config } from '@stacksjs/config'
import { docPages } from '../../resources/data/docs'
import { ENGINE_IDS } from '../../resources/data/engines'
import { FEATURE_SLUGS } from '../../resources/data/features'

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

export default new Action({
  name: 'SitemapAction',
  description: 'Generate the SearchHQ XML sitemap across all public marketing, feature, comparison, migration and docs routes',
  method: 'GET',

  handle() {
    const rawUrl = String(config.app.url || 'https://searchhq.org').replace(/\/+$/, '')
    const base = /^https?:\/\//.test(rawUrl) ? rawUrl : `https://${rawUrl}`

    const entries: Array<{ path: string, priority: string, changefreq: string }> = [
      { path: '/', priority: '1.0', changefreq: 'daily' },
      { path: '/features', priority: '0.9', changefreq: 'weekly' },
      { path: '/pricing', priority: '0.9', changefreq: 'weekly' },
      { path: '/benchmarks', priority: '0.9', changefreq: 'weekly' },
      { path: '/demo', priority: '0.8', changefreq: 'weekly' },
      { path: '/docs', priority: '0.9', changefreq: 'weekly' },
      { path: '/migrate', priority: '0.8', changefreq: 'weekly' },
      { path: '/status', priority: '0.6', changefreq: 'daily' },
      ...ENGINE_IDS.flatMap(id => [
        { path: `/compare/${id}`, priority: '0.9', changefreq: 'weekly' },
        { path: `/migrate/${id}`, priority: '0.8', changefreq: 'weekly' },
      ]),
      ...FEATURE_SLUGS.map(slug => ({ path: `/features/${slug}`, priority: '0.7', changefreq: 'weekly' })),
      ...docPages.map(doc => ({ path: `/docs/${doc.slug}`, priority: '0.8', changefreq: 'weekly' })),
    ]

    const urls = entries
      .map(e => `  <url>\n    <loc>${escapeXml(`${base}${e.path}`)}</loc>\n    <changefreq>${e.changefreq}</changefreq>\n    <priority>${e.priority}</priority>\n  </url>`)
      .join('\n')

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`

    return new Response(xml, {
      status: 200,
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, max-age=3600',
      },
    })
  },
})
