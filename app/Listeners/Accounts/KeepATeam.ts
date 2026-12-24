import { defineListener } from '@stacksjs/events'
import { giveTeamToStranded } from '../../Support/erase'

/** Somebody who left their last team, or was removed from it, gets one of their own: without a team the dashboard refuses them. */
export default defineListener({
  listensTo: 'team:member-removed',
  async handle(event) {
    await giveTeamToStranded([event.userId])
  },
})
