import { Action } from '@stacksjs/actions/runtime'
import { log } from '@stacksjs/logging'
import { createCspReportHandler } from '@stacksjs/router'

/** Every page view repeats the same few, and extensions add their own: each is logged once, up to a limit. */
const MOST = 200
const seen = new Set<string>()

function place(uri: string | undefined): string {
  try {
    const url = new URL(uri ?? '')
    return url.origin === 'null' ? url.protocol : url.origin
  }
  catch {
    return uri || 'unknown'
  }
}

const receive = createCspReportHandler({
  maxBytes: 16_384,
  onReport(report) {
    const page = URL.canParse(report.documentUri ?? '') ? new URL(report.documentUri!).pathname : 'unknown'
    const what = `${report.effectiveDirective ?? report.violatedDirective ?? 'unknown'} ${place(report.blockedUri)} on ${page}`.slice(0, 300)
    if (seen.has(what) || seen.size >= MOST)
      return
    seen.add(what)
    log.warn(`[csp] would block ${what}`)
  },
})

export default new Action({
  name: 'CspReportAction',
  description: 'Collects what the content security policy would have blocked',
  method: 'POST',

  async handle(request) {
    return await receive(request as unknown as Request)
  },
})
