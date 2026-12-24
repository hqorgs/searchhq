import { afterEach, describe, expect, it } from 'bun:test'
import { config } from '@stacksjs/config'
import SecurityTxtAction from '../../app/Actions/SecurityTxtAction'

const contact = config.searchhq.contactEmail
const answer = () => (SecurityTxtAction.handle as () => Response)()

describe('/.well-known/security.txt', () => {
  afterEach(() => {
    config.searchhq.contactEmail = contact
  })

  it('names the contact address and when to look again', async () => {
    config.searchhq.contactEmail = 'security@example.test'
    const text = await answer().text()
    expect(text).toContain('Contact: mailto:security@example.test\n')
    const expires = Date.parse(/^Expires: (.+)$/m.exec(text)![1]!)
    // RFC 9116 asks for less than a year.
    expect(expires).toBeGreaterThan(Date.now() + 170 * 86_400_000)
    expect(expires).toBeLessThan(Date.now() + 365 * 86_400_000)
  })

  it('does not exist without an address to write to', () => {
    config.searchhq.contactEmail = ''
    expect(answer().status).toBe(404)
  })
})
