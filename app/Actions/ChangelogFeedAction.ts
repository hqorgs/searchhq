import { Action } from '@stacksjs/actions/runtime'
import { changelogFeed, releases } from '../../resources/data/changelog'
import { siteUrl } from '../Support/siteUrl'

export default new Action({
  name: 'ChangelogFeedAction',
  description: 'The releases of SearchHQ as an RSS feed',
  method: 'GET',

  handle() {
    return new Response(changelogFeed(releases(), siteUrl()), { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } })
  },
})
