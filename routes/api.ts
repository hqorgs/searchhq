import { route } from '@stacksjs/router'
import { teamCan } from '../app/Support/team-permissions'

/**
 * This file is the entry point for your application's API routes.
 * The routes defined here are automatically registered. Last but
 * not least, you may also create any other `routes/*.ts` files.
 *
 * Every route in this file is mounted under `/api`. The prefix comes from
 * the `'api'` key in `app/Routes.ts` and lines up with the path the dev
 * proxy forwards (`/api/*`), so `route.get('/hello', ...)` below answers
 * `GET /api/hello`. Paths at the document root belong in a route file
 * whose registry entry sets `prefix: ''`.
 *
 * Framework routes (auth, dashboard, commerce, CMS, etc.) are loaded
 * automatically from storage/framework/defaults/routes/dashboard.ts.
 * You do NOT need to define them here — only add your own custom routes.
 *
 * @see https://docs.stacksjs.com/routing
 */

// Your custom routes go here. This one answers `GET /api/hello`:
// Projects of the current team. Each action scopes by the requester's team,
// so another team's project answers 404. What each role may do is
// config/searchhq.ts `teamPermissions`: a viewer lists projects and keys, a
// member also creates and rotates them, owners and admins manage people.
// The pool is shared, so storing documents in it takes an address somebody has
// shown they read, as creating a key does.
route.group({ prefix: '/projects', middleware: ['auth', 'team'] }, () => {
  route.get('/', 'Actions/Project/ListProjectsAction').middleware(teamCan('projects.view'))
  route.post('/', 'Actions/Project/CreateProjectAction').middleware(['verified', teamCan('projects.manage')]).rateLimit(30, 'minute')
  route.patch('/{project}', 'Actions/Project/UpdateProjectAction').middleware(teamCan('projects.manage'))
  route.post('/{project}/archive', 'Actions/Project/ArchiveProjectAction').middleware(teamCan('projects.manage')).rateLimit(30, 'minute')
  route.post('/{project}/restore', 'Actions/Project/RestoreProjectAction').middleware(teamCan('projects.manage')).rateLimit(30, 'minute')
  route.delete('/{project}', 'Actions/Project/DeleteProjectAction').middleware(teamCan('projects.delete')).rateLimit(30, 'minute')

  // API keys of a project: admin, search-only and scoped (app/Support/apiKeys.ts).
  // Creating and rotating issue a new key, so they need a verified email
  // address; changing and revoking do not.
  route.get('/{project}/keys', 'Actions/ApiKey/ListApiKeysAction').middleware(teamCan('keys.view'))
  route.post('/{project}/keys', 'Actions/ApiKey/CreateApiKeyAction').middleware(['verified', teamCan('keys.manage')]).rateLimit(60, 'minute')
  route.patch('/{project}/keys/{key}', 'Actions/ApiKey/UpdateApiKeyAction').middleware(teamCan('keys.manage'))
  route.post('/{project}/keys/{key}/rotate', 'Actions/ApiKey/RotateApiKeyAction').middleware(['verified', teamCan('keys.manage')]).rateLimit(60, 'minute')
  route.post('/{project}/keys/{key}/revoke', 'Actions/ApiKey/RevokeApiKeyAction').middleware(teamCan('keys.manage'))

  // Shared-pool namespace status, quota sync, collections, documents, search
  // playground, synonyms, curations and analytics.
  route.get('/{project}/pool', 'Actions/Pool/GetProjectPoolAction').middleware(teamCan('projects.view'))
  route.post('/{project}/pool/sync', 'Actions/Pool/SyncProjectPoolAction').middleware(teamCan('projects.manage')).rateLimit(30, 'minute')
  route.get('/{project}/collections', 'Actions/Search/ListCollectionsAction').middleware(teamCan('projects.view'))
  route.post('/{project}/collections', 'Actions/Search/CreateCollectionAction').middleware(teamCan('projects.manage')).rateLimit(60, 'minute')
  route.delete('/{project}/collections/{collection}', 'Actions/Search/DeleteCollectionAction').middleware(teamCan('projects.manage')).rateLimit(60, 'minute')
  route.patch('/{project}/collections/{collection}', 'Actions/Search/ChangeCollectionAction').middleware(teamCan('projects.manage')).rateLimit(60, 'minute')
  route.post('/{project}/collections/{collection}/copy', 'Actions/Search/CopyCollectionAction').middleware(teamCan('projects.manage')).rateLimit(20, 'minute')
  route.get('/{project}/collections/{collection}/documents', 'Actions/Search/ListDocumentsAction').middleware(teamCan('projects.view'))
  route.post('/{project}/collections/{collection}/documents', 'Actions/Search/UpsertDocumentsAction').middleware(['verified', teamCan('projects.manage')]).rateLimit(600, 'minute')
  route.delete('/{project}/collections/{collection}/documents', 'Actions/Search/DeleteDocumentsAction').middleware(teamCan('projects.manage')).rateLimit(60, 'minute')
  route.get('/{project}/collections/{collection}/export', 'Actions/Search/ExportDocumentsAction').middleware(teamCan('projects.view')).rateLimit(30, 'minute')
  route.get('/{project}/collections/{collection}/documents/{doc}', 'Actions/Search/GetDocumentAction').middleware(teamCan('projects.view')).rateLimit(600, 'minute')
  route.delete('/{project}/collections/{collection}/documents/{doc}', 'Actions/Search/DeleteDocumentAction').middleware(teamCan('projects.manage')).rateLimit(600, 'minute')
  // A playground search is billed, so it needs more than read access.
  route.post('/{project}/collections/{collection}/search', 'Actions/Search/PlaygroundSearchAction').middleware(teamCan('keys.manage')).rateLimit(300, 'minute')
  route.get('/{project}/collections/{collection}/synonyms', 'Actions/Search/ListSynonymsAction').middleware(teamCan('projects.view'))
  route.put('/{project}/collections/{collection}/synonyms/{rule}', 'Actions/Search/UpsertSynonymAction').middleware(teamCan('projects.manage')).rateLimit(600, 'minute')
  route.delete('/{project}/collections/{collection}/synonyms/{rule}', 'Actions/Search/DeleteSynonymAction').middleware(teamCan('projects.manage')).rateLimit(600, 'minute')
  route.get('/{project}/collections/{collection}/curations', 'Actions/Search/ListCurationsAction').middleware(teamCan('projects.view'))
  route.put('/{project}/collections/{collection}/curations/{rule}', 'Actions/Search/UpsertCurationAction').middleware(teamCan('projects.manage')).rateLimit(600, 'minute')
  route.delete('/{project}/collections/{collection}/curations/{rule}', 'Actions/Search/DeleteCurationAction').middleware(teamCan('projects.manage')).rateLimit(600, 'minute')
  route.post('/{project}/collections/{collection}/rules', 'Actions/Search/ImportRulesAction').middleware(teamCan('projects.manage')).rateLimit(60, 'minute')
  route.get('/{project}/aliases', 'Actions/Search/ListAliasesAction').middleware(teamCan('projects.view'))
  route.put('/{project}/aliases/{alias}', 'Actions/Search/SaveAliasAction').middleware(teamCan('projects.manage')).rateLimit(600, 'minute')
  route.delete('/{project}/aliases/{alias}', 'Actions/Search/DeleteAliasAction').middleware(teamCan('projects.manage')).rateLimit(600, 'minute')
  route.get('/{project}/presets', 'Actions/Search/ListPresetsAction').middleware(teamCan('projects.view'))
  route.put('/{project}/presets/{preset}', 'Actions/Search/SavePresetAction').middleware(teamCan('projects.manage')).rateLimit(600, 'minute')
  route.delete('/{project}/presets/{preset}', 'Actions/Search/DeletePresetAction').middleware(teamCan('projects.manage')).rateLimit(600, 'minute')
  route.get('/{project}/stopwords', 'Actions/Search/ListStopwordsAction').middleware(teamCan('projects.view'))
  route.put('/{project}/stopwords/{set}', 'Actions/Search/SaveStopwordsAction').middleware(teamCan('projects.manage')).rateLimit(600, 'minute')
  route.delete('/{project}/stopwords/{set}', 'Actions/Search/DeleteStopwordsAction').middleware(teamCan('projects.manage')).rateLimit(600, 'minute')
  route.get('/{project}/analytics', 'Actions/Search/AnalyticsAction').middleware(teamCan('projects.view'))
})

// Keys that manage projects from CI or Terraform. They pass `auth` on the
// routes under `/projects` above and nowhere else, so never here.
route.group({ prefix: '/management-keys', middleware: ['auth', 'team', teamCan('settings.manage')] }, () => {
  route.get('/', 'Actions/ManagementKey/ListManagementKeysAction')
  route.post('/', 'Actions/ManagementKey/CreateManagementKeyAction').middleware('verified').rateLimit(20, 'minute')
  route.delete('/{key}', 'Actions/ManagementKey/RevokeManagementKeyAction')
})

// Dedicated zig-search clusters (ts-cloud lifecycle: create, resize, replace,
// destroy, and per-cluster health status). Creating and changing one needs a
// plan with `byoc_clusters` (402 otherwise); listing, status and destroying
// do not, so a team that moved to a smaller plan can still see and remove
// what it has.
route.group({ prefix: '/clusters', middleware: ['auth', 'team'] }, () => {
  route.get('/', 'Actions/Cluster/ListClustersAction').middleware(teamCan('projects.view'))
  route.post('/', 'Actions/Cluster/CreateClusterAction').middleware([teamCan('clusters.manage'), 'plan:byoc_clusters'])
  route.get('/{cluster}', 'Actions/Cluster/GetClusterAction').middleware(teamCan('projects.view'))
  route.post('/{cluster}/resize', 'Actions/Cluster/ResizeClusterAction').middleware([teamCan('clusters.manage'), 'plan:byoc_clusters'])
  route.post('/{cluster}/replace', 'Actions/Cluster/ReplaceClusterAction').middleware([teamCan('clusters.manage'), 'plan:byoc_clusters'])
  route.delete('/{cluster}', 'Actions/Cluster/DestroyClusterAction').middleware(teamCan('clusters.manage'))
  route.get('/{cluster}/status', 'Actions/Cluster/TeamClusterStatusAction').middleware(teamCan('projects.view'))
})

// Public per-cluster status endpoint (feeds `/status/{cluster}`).
route.get('/status/{cluster}', 'Actions/Cluster/ClusterStatusAction').rateLimit(120, 'minute')

// Public instant-search demo endpoint (feeds `/demo`).
route.get('/demo/search', 'Actions/Demo/DemoSearchAction').rateLimit(300, 'minute')

// What the search in the marketing header lists.
route.get('/site-search', 'Actions/Site/SiteSearchAction').rateLimit(300, 'minute')

// Public operational health and OpenAPI 3.1 specification.
route.get('/health', 'Actions/HealthAction').rateLimit(300, 'minute')
route.get('/health/history', 'Actions/HealthHistoryAction').rateLimit(120, 'minute')
route.get('/health/incidents', 'Actions/IncidentsAction').rateLimit(120, 'minute')
// What browsers say the page policy would have blocked (config/server.ts). They
// send it by themselves, so it carries no CSRF token.
// The hosted widget on customers' sites says what was searched, where its page asks for it.
route.post('/widget-searches', 'Actions/WidgetSearchAction').skipCsrf().rateLimit(120, 'minute')
route.post('/csp-report', 'Actions/CspReportAction').skipCsrf().rateLimit(60, 'minute')
route.get('/openapi.json', 'Actions/OpenApiAction')

// Billing: shared-pool tiers, dedicated hourly metering, spend caps and invoices.
route.group({ prefix: '/billing', middleware: ['auth', 'team'] }, () => {
  route.get('/', 'Actions/Billing/BillingSummaryAction').middleware(teamCan('billing.view'))
  route.post('/plan', 'Actions/Billing/UpdatePlanAction').middleware(teamCan('billing.manage')).rateLimit(20, 'minute')
  route.post('/checkout', 'Actions/Billing/StartCheckoutAction').middleware(teamCan('billing.manage')).rateLimit(20, 'minute')
  route.post('/portal', 'Actions/Billing/OpenPortalAction').middleware(teamCan('billing.manage')).rateLimit(20, 'minute')
  route.patch('/spend-cap', 'Actions/Billing/UpdateSpendCapAction').middleware(teamCan('billing.manage')).rateLimit(20, 'minute')
  route.patch('/email', 'Actions/Billing/UpdateBillingEmailAction').middleware(teamCan('billing.manage')).rateLimit(20, 'minute')
  route.patch('/details', 'Actions/Billing/UpdateBilledToAction').middleware(teamCan('billing.manage')).rateLimit(20, 'minute')
  route.get('/invoices', 'Actions/Billing/ListInvoicesAction').middleware(teamCan('billing.view'))
  route.get('/invoices/{invoice}', 'Actions/Billing/ShowInvoiceAction').middleware(teamCan('billing.view'))
})

// What Stripe says about the plans teams buy. Its signature stands in for a session.
route.post('/webhooks/stripe', 'Actions/Webhooks/StripeWebhookAction').skipCsrf().rateLimit(600, 'minute')

// The signed-in member's current team, role, permissions and other teams:
// what every dashboard page reads to show only the controls the role holds.
// Every member may read it and the team's settings; owners and admins change
// the settings (the default project). A team's people are the framework's
// `/api/teams/{id}/...` routes.
// No `team` here: a member the team still waits for to set up two-factor
// sign-in has to be able to read that. The action refuses somebody without a team.
route.get('/team', 'Actions/Team/TeamContextAction').middleware('auth')
route.get('/team/settings', 'Actions/Team/TeamSettingsAction').middleware(['auth', 'team'])
route.patch('/team/settings', 'Actions/Team/UpdateTeamSettingsAction').middleware(['auth', 'team', teamCan('settings.manage')]).rateLimit(60, 'minute')

// The dashboard's Rex theme (#2): a plain form POST from the account page that
// stores a cookie and redirects back. No session needed; SaveThemeAction checks
// the request came from one of our own pages instead of a CSRF token.
route.post('/theme', 'Actions/Account/SaveThemeAction').skipCsrf().rateLimit(30, 'minute')

// The Mac app's one read. Its sign-in has no page to take a CSRF token from, so
// it asks for one here.
route.get('/desktop/overview', 'Actions/Desktop/OverviewAction').middleware(['auth', 'team'])
route.get('/csrf-token', 'Actions/Auth/CsrfTokenAction')

// The current team's audit log: owners and admins only. Entries are appended
// by the application; nothing edits one.
route.get('/audit-log', 'Actions/Audit/ListAuditLogAction').middleware(['auth', 'team', teamCan('audit.view')])
route.get('/audit-log/export', 'Actions/Audit/ExportAuditLogAction').middleware(['auth', 'team', teamCan('audit.view')]).rateLimit(20, 'minute')
route.get('/audit-log/actors', 'Actions/Audit/AuditActorsAction').middleware(['auth', 'team', teamCan('audit.view')])
route.group({ prefix: '/audit-log/webhooks', middleware: ['auth', 'team', teamCan('audit.view'), teamCan('settings.manage')] }, () => {
  route.get('/', 'Actions/Audit/ListWebhooksAction')
  route.post('/', 'Actions/Audit/AddWebhookAction').rateLimit(20, 'minute')
  route.patch('/{webhook}', 'Actions/Audit/ChangeWebhookAction').rateLimit(20, 'minute')
  route.delete('/{webhook}', 'Actions/Audit/RemoveWebhookAction')
  route.post('/{webhook}/rotate', 'Actions/Audit/RotateWebhookSecretAction')
  route.post('/{webhook}/resume', 'Actions/Audit/ResumeWebhookAction')
  route.post('/{webhook}/test', 'Actions/Audit/TestWebhookAction').rateLimit(20, 'minute')
})

// `/coming-soon` is served as an STX view from
// `storage/framework/defaults/resources/views/coming-soon.stx`. The
// view auto-resolves through stx-serve, so no route registration is
// needed here. To activate the holding page across the whole app:
//
//   ./buddy coming-soon [--secret=my-magic-token]
//
// Launch the site with `./buddy launch`. Maintenance mode (503 page,
// distinct cookie + state file) is the separate `./buddy down` /
// `./buddy up` pair.
