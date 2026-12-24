import { Action } from '@stacksjs/actions/runtime'
import { config } from '@stacksjs/config'
import { siteUrl } from '../Support/siteUrl'

const VALID_DAYS = 180

/**
 * Where to report a security problem (RFC 9116). The file has to name a way to
 * reach somebody, so without a contact address there is none.
 */
export default new Action({
  name: 'SecurityTxtAction',
  description: 'How to report a security problem to SearchHQ',
  method: 'GET',

  handle() {
    const contact = config.searchhq.contactEmail
    if (!contact)
      return new Response('Not found\n', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } })
    const expires = new Date(Date.now() + VALID_DAYS * 86_400_000)
    expires.setUTCHours(0, 0, 0, 0)
    const lines = [`Contact: mailto:${contact}`, `Expires: ${expires.toISOString()}`, 'Preferred-Languages: en', `Canonical: ${siteUrl('/.well-known/security.txt')}`]
    return new Response(`${lines.join('\n')}\n`, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=86400' } })
  },
})
