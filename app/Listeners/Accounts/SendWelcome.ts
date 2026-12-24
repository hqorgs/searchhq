import { defineListener } from '@stacksjs/events'
import { job } from '@stacksjs/queue'

/** Welcomes a new account by mail, from the queue, so a slow mail server delays nobody's sign-up. */
export default defineListener({
  listensTo: 'user:registered',
  async handle(event) {
    const email = event.to ?? event.email
    if (email)
      await job('SendWelcomeEmail', { email: String(email), name: event.name }).dispatch()
  },
})
