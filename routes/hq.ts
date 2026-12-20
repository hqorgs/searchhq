/**
 * SearchHQ as an HQ service (`@stacksjs/hq/service`, wired in app/Hq/service.ts).
 *
 * `buddy hq:connect searchhq` drives the connect endpoints, an app's server
 * reads usage with its read key, and InfraHQ reports post-deploy index syncs
 * with the ingest key. Registered at the root in app/Routes.ts, because every
 * HQ client calls these exact paths.
 *
 * - Starting a connect is open (the CLI has no session) and skips CSRF for
 *   that reason. It creates nothing but a pending, hashed code.
 * - Polling is open: the code is the secret, it is single-use, and the keys
 *   are sealed under it until collected.
 * - Approving mints keys, so it takes a verified member of the team whose role
 *   holds `keys.manage`, keeps CSRF protection, and needs the confirmation
 *   code from the terminal.
 * - Usage and index sync authenticate with a project API key, never a body
 *   field.
 */

import { route } from '@stacksjs/router'
import { teamCan } from '../app/Support/team-permissions'

route.post('/api/cli/connect', 'Actions/Hq/StartConnectAction').rateLimit(10, 'minute').skipCsrf()
route.get('/api/cli/connect/{code}', 'Actions/Hq/PollConnectAction').rateLimit(120, 'minute')
route.get('/api/cli/connect/{code}/describe', 'Actions/Hq/DescribeConnectAction').middleware('auth').rateLimit(30, 'minute')
route.post('/api/cli/connect/{code}/approve', 'Actions/Hq/ApproveConnectAction').middleware(['auth', 'team', 'verified', teamCan('keys.manage')]).rateLimit(10, 'minute')

route.get('/api/v1/usage', 'Actions/Hq/UsageAction').rateLimit(60, 'minute')
route.post('/api/v1/indexes/sync', 'Actions/Hq/IndexSyncAction').skipCsrf().rateLimit(60, 'minute')
route.get('/api/v1/summary', 'Actions/Hq/SummaryAction').rateLimit(60, 'minute')
