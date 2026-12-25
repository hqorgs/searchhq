import VerifiedPerson from '@stacksjs/defaults/app/Middleware/EnsureEmailIsVerified.ts'
import { Middleware } from '@stacksjs/router'
import { managementKeyOf } from '../Support/managementKeys'

/** The framework's `verified` middleware. A management key passes: only somebody with a verified address can make one. */
export default new Middleware({
  name: 'verified',
  priority: 4,

  async handle(request) {
    if (!managementKeyOf(request))
      await VerifiedPerson.handle(request)
  },
})
