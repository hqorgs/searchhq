import { defineListener } from '@stacksjs/events'
import { logActivity } from '@stacksjs/orm'
import { ensureDefaultProject } from '../Projects/CreateDefaultProject'

/**
 * Keep proof of what a new account agreed to: the version of the terms it was
 * shown (config/auth.ts `registration.terms`) and when, in its team's audit
 * log. The framework checks the box was ticked and passes both along.
 */
export default defineListener({
  listensTo: 'user:registered',
  async handle(event) {
    const { id, termsVersion, termsAcceptedAt } = event as { id?: unknown, termsVersion?: string, termsAcceptedAt?: string }
    if (!id || !termsVersion || !termsAcceptedAt)
      return
    const teamId = await ensureDefaultProject(Number(id))
    await logActivity({
      type: 'account.terms_accepted',
      description: `Agreed to the terms of service and privacy policy of ${termsVersion}`,
      subject: { type: 'User', id: Number(id) },
      teamId,
      properties: { version: termsVersion, accepted_at: termsAcceptedAt },
      changes: null,
    })
  },
})
