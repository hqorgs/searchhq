import { config } from '@stacksjs/config'

/** A page of this site as a full URL. `config.app.url` may be a bare host, and gains https:// then. */
export function siteUrl(path = ''): string {
  const base = String(config.app.url || 'searchhq.org').replace(/\/+$/, '')
  return `${/^https?:\/\//.test(base) ? base : `https://${base}`}${path}`
}
