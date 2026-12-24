import { Action } from '@stacksjs/actions/runtime'
import { config } from '@stacksjs/config'
import { dynamicPages, fixedPages } from '../../resources/data/publicPages'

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

    const urls = [...fixedPages, ...dynamicPages]
      .map(path => `  <url>\n    <loc>${escapeXml(`${base}${path}`)}</loc>\n  </url>`)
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
