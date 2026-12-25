import { Action } from '@stacksjs/actions/runtime'
import { incidentFeed, publicIncidents } from '../Support/incidents'
import { siteUrl } from '../Support/siteUrl'

export default new Action({
  name: 'IncidentFeedAction',
  description: 'The incidents of the last 90 days as an RSS feed',
  method: 'GET',

  async handle() {
    return new Response(incidentFeed(await publicIncidents(), siteUrl()), { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8', 'Cache-Control': 'public, max-age=60' } })
  },
})
