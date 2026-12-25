import { greetingName } from '@stacksjs/auth'
import { config } from '@stacksjs/config'
import { mail, template } from '@stacksjs/email'
import { log } from '@stacksjs/logging'
import { Job } from '@stacksjs/queue'
import { siteUrl } from '../Support/siteUrl'

export default new Job({
  name: 'SendWelcomeEmail',
  description: 'Send a welcome email to a new user',
  queue: 'emails',
  tries: 3,
  backoff: 60,
  timeout: 30,

  async handle(payload: { email: string, name?: string }) {
    const { email } = payload
    // Untrusted: the address is unconfirmed and the name is whatever was typed
    // at sign-up. A first name, or no name at all, and never a link.
    const name = greetingName(payload.name) || 'there'

    if (!email) {
      log.warn('[job] SendWelcomeEmail: no email provided')
      return
    }

    log.debug(`[job] Sending welcome email to ${email}`)

    const { html, text } = await template('welcome', {
      subject: 'Welcome!',
      variables: { name, dashboardUrl: siteUrl('/dashboard/keys'), quickstartUrl: siteUrl('/docs/quickstart'), widgetUrl: siteUrl('/docs/web-component') },
    })

    const appName = config.app.name || 'our app'

    await mail.sendOrFail({
      to: email,
      subject: `Welcome to ${appName}!`,
      html,
      text,
    })

    log.info(`[job] Welcome email sent to ${email}`)
  },
})
