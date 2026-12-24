import { Action } from '@stacksjs/actions/runtime'
import { siteSearchItems } from '../../../resources/data/siteSearch'

export default new Action({
  name: 'SiteSearchAction',
  description: 'The pages the site search in the header lists',
  method: 'GET',

  handle() {
    return Response.json({ data: siteSearchItems }, { headers: { 'Cache-Control': 'public, max-age=300, stale-while-revalidate=86400' } })
  },
})
