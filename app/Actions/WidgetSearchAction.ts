import type { WidgetReport } from '../Support/widgetSearches'
import { Action } from '@stacksjs/actions/runtime'
import { recordWidgetSearch } from '../Support/widgetSearches'

const MOST_BYTES = 4096
/** The page the widget is on may read how it went, so a refusal can be found in its browser's tools. */
const HEADERS = { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' }

/**
 * `POST /api/widget-searches`, from the hosted widget on a customer's site.
 * The JSON arrives as plain text: the browser then sends it without asking
 * first, also while the page is being left.
 */
export default new Action({
  name: 'WidgetSearchAction',
  description: 'Count a search made in the hosted widget',
  method: 'POST',

  async handle(request) {
    const { headers } = request as unknown as Request
    const answer = (status: number, message: string) => Response.json({ message }, { status, headers: HEADERS })
    if (Number(headers.get('content-length') ?? 0) > MOST_BYTES)
      return answer(413, 'The report is too long.')
    try {
      const text = await (request as unknown as Request).text()
      if (text.length > MOST_BYTES)
        return answer(413, 'The report is too long.')
      const report: unknown = JSON.parse(text || '{}')
      await recordWidgetSearch((report && typeof report === 'object' ? report : {}) as WidgetReport, headers.get('origin'))
      return new Response(null, { status: 204, headers: HEADERS })
    }
    catch (error) {
      if (error instanceof SyntaxError)
        return answer(422, 'The report is not JSON.')
      const status = Number((error as { status?: unknown }).status)
      if (status >= 400 && status < 500)
        return answer(status, (error as Error).message)
      throw error
    }
  },
})
