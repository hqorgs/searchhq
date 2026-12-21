# SearchHQ improvement backlog (audit 2026-12-19)

This read-only audit covered the backend, the frontend, and tests, config and CI. Overlapping findings have been merged.
Each entry gives a severity (H/M/L), a rough effort (S/M/L) and where the problem is.
The top findings in each section were checked by hand against the code.

---

## 0. Uncommitted work: fix before committing (`routes/hq.ts`, `routes/hq-provision.ts`, `config/saas.ts`)

> **Done 2026-12-20:** items 1-10.
> - `routes/hq.ts` now runs on `@stacksjs/hq/service` (`app/Hq/`), on real team projects and real `searchhq_sk_` keys.
> - `routes/hq-provision.ts` was removed. Its signature check survives as `app/Hq/signature.ts`.
> - Tests: `tests/feature/hq-connect.test.ts`, `tests/hq-service.test.ts`, `tests/unit/hq-signature.test.ts`.
>
> **Done 2026-12-20:** items 11-12.
> - `config/saas.ts` is now built from `config/searchhq.ts` `pool.tiers`, each of which lists its `features`.
> - The meter names were not a bug. `overage.meter` and `pricing.meter` are Stripe meter event names, a separate namespace from the app's meters; `config/saas.ts` now says so.
> - Dedicated usage is metered in cents against a one-cent price, because cluster sizes cost different amounts per hour.
> - `plan:<feature>` middleware (`app/Middleware/Plan.ts`) returns 402 for cluster create, resize and replace (`byoc_clusters`) and for the spend cap (`spend_caps`). Raft needs `raft_quorum`.
> - Per your decision, the audit log is on every plan.
>
> **Done 2026-12-20:** items 72, 79, 80, 82 and 83, most of 81, and the pricing page part of 104.
> - `/pricing` is back on the site layout and shows the four pool tiers billing charges, the dedicated cluster rates, and an estimator. All of it comes from `config/searchhq.ts` through `resources/data/pricing.ts`.
> - One estimator (`resources/data/pricing-estimate.ts`) serves the page and the tests. It charges what `app/Billing/billing.ts` does.
> - The annual toggle is gone. Still open from 81: `register.stx` drops `?plan=`; every CTA links to `/register` for now.
> - The home page, `CallToAction`, `public/llms.txt` and `public/og-card.svg` no longer quote the old plans. `llms.txt` is static, so it lists the tiers by hand and links `/pricing`.
>
> **Done 2026-12-20:** items 13-19 and 21-27, and item 20 in part.
> - 13: `/api/status/{cluster}` and `/status/{cluster}` find a cluster by uuid only, never a deleted one, and show a redacted payload (`publicClusterStatus`: no hostname, provider, region, zones, version or peers). The status page is `noindex`.
> - 14: snapshot buckets, GCP role ids and cluster labels use `<slug>-t<team>` (the hostname's first label), cut to each provider's limit with a hash.
> - 15-17: archiving revokes the namespace's engine key (`DELETE /v1/keys/{id}`) instead of writing quotas of 0, which the engine reads as unlimited. Customer keys are revoked first, engine failures throw, and a suspended namespace refuses work until restored. `engine_admin_key` is encrypted at rest (`encrypted: true`); old plaintext rows still read and are encrypted on their next write.
> - 18: `/api/desktop/*` needs sign-in and answers for the caller's team only. Platform alerts (backup drills) are never shown to a team. Production does not mount these routes.
> - 19: engine 401/403 become a 502 with a generic message, and engine 5xx become 502 (`engineError`).
> - 20 (partial): the page CSP is on in report-only mode. Enforcing it needs stx's reactive expressions precompiled, because they run through `new Function`, and each page checked in a browser.
> - 21: cache, queue, failed-job, batch and realtime prefixes are `searchhq:*`, and `CACHE_PREFIX` is read.
> - 22: `hostKey: 'pin'`, with the host's keys committed in `storage/cloud/ssh/known_hosts`.
> - 23: security events are on in production (SQLite locks up with them locally). The password policy is 12 characters, a history of 5, and the breach check in production. `apiKeys.maxLifetime` stays off on purpose: a forced expiry would break customer integrations.
> - 24: wildcard origins over a public suffix (`*.co.uk`, `*.github.io`, `*.vercel.app`, ...) are refused.
> - 25: the pool response shows `mode` instead of the internal engine URL.
> - 26: log redaction covers `key`, `ingestKey`, `readKey`, `confirmCode`, `sealedGrant` and the `X-SearchHQ-Key` header.
> - 27: realtime CORS falls back to the app's own domain in production, never localhost.
>
> **Done 2026-12-21:** items 28-41 (28 in part).
> - 28 (partial): `SyncPoolUsage` (`app/Billing/usage-sync.ts`, every five minutes in `app/Scheduler.ts`) reads each namespace's engine search counter and bills what it served since the last sync, minus playground searches already billed. Still open: production runs no scheduler or queue worker (only `searchhq-main` and `searchhq-api`), so the job does not run there yet (item 144), and the engine has no way to stop a namespace's searches, so going over a limit is billed and reported to ops, not refused.
> - 29: `recordSearchUsage` is one conditional `UPDATE ... SET monthly_searches = monthly_searches + ?` that only applies inside the free limit and the spend cap.
> - 30, 31: dedicated clusters bill from a per-cluster ledger (`cluster_usage_segments`): opened when a cluster runs, re-priced on resize, closed on destroy. `dedicated_hours` is no longer read.
> - 32: new clusters are `provisioning`, with no fake health check, and bill nothing until `markClusterRunning` (nothing calls it yet: there is no provisioner). Resize and replace no longer set `healthy`. Create refuses past `clusters.maxPerTeam` (10) and at the spend cap.
> - 33: the spend cap counts dedicated charges so far.
> - 34: a rollover stores the period in `billing_periods`, and `/api/billing/invoices` lists them after the upcoming one.
> - 35: the first billing row is `INSERT ... ON CONFLICT DO NOTHING`, and the rollover re-reads the row under a lock and only writes if it still holds the old period.
> - 36: `/api/billing/plan` never grants a paid tier (402, checkout first) and refuses leaving one with a live subscription. `changeTeamPlan` updates every namespace before the plan and puts them back if one fails.
> - 37: the `billing` role is tested: it can read and change billing, an admin can read it only.
> - 38: ops alerts are emailed (`mail.sendOrFail`, directly, as nothing works the queue in production) and report `delivered`. The spend cap alert is claimed with a conditional UPDATE and given back if it was not delivered.
> - 39: the playground checks the quota before searching, refunds a failed search, and needs `keys.manage`.
> - 40: billing audit writes are no longer swallowed.
> - 41: `billing.view` (owner, admin, billing) guards `GET /api/billing` and `/api/billing/invoices`; the billing page explains the refusal to other roles.

1. **H/S** `routes/hq.ts:113-123`: `POST /api/v1/indexes/sync` only checks that the header starts with `bearer `, so any token is accepted. Fix: verify the key with `verifyApiKey` and take the project from the key, not from the request body.
2. **H/S** `routes/hq.ts:94-111`: CLI-connect approval is open to CSRF.
   - The route is cookie-authenticated and calls `.skipCsrf()`.
   - The confirm code is optional (`if (confirm && ...)`, line 104).
   - An attacker's page can therefore approve the attacker's own code from a signed-in victim's browser.
   - Fix: require `confirm`, compare it with `timingSafeEqual`, and drop `skipCsrf`.
3. **H/M** `routes/hq.ts:94-111`: approval only needs `auth`. There is no `verified` check, no `teamCan('keys.manage')`, and no team or project binding, so a viewer can mint "admin" keys.
4. **H/M** `routes/hq.ts:106-109`: the keys minted here (`shq_admin_` and `shq_search_`) are never registered in `apiKeys.ts`, so they authenticate nothing.
   - The recognised prefixes are `searchhq_sk_` and `searchhq_pk_` (`config/auth.ts:121`).
   - The keys are also stored in plaintext until the CLI polls for them, and forever if it never does.
   - Fix: issue keys through `createApiKey`.
5. **H/S** `routes/hq-provision.ts`:
   - `verifyHqWebhookReplay` is defined but never called.
   - `/api/v1/indexes/provision` needs no auth and mints random `srch_live_` keys that are never stored, so it is not idempotent.
   - `/api/v1/multi-search` is a stub that always returns `hits: []`.
   - The file is not registered in `app/Routes.ts` today, so it is dead code, but registering it would ship an open endpoint.
   - The guard itself can throw a `RangeError` (a 500) on multibyte signatures, and it has no nonce store.
6. **M/S** `routes/hq.ts:125-133`: `/api/v1/usage` needs no auth, counts across all tenants, and uses hardcoded limits. Its `documents` limit is 100k, while the free tier is 50k.
7. **M/M** `routes/hq.ts:7-36`: it uses a separate raw `bun:sqlite` file in `storage/framework/runtime/` with a hand-written `CREATE TABLE`.
   - That bypasses model-driven migrations, which the last commit just started enforcing.
   - Each instance gets its own store, and production uses Postgres.
   - Expired rows are never pruned.
   - Fix: move this to `CliConnectSession` and `IndexSyncEvent` models.
8. **M/S** `routes/hq.ts:78-92`: a repeat poll after the keys are delivered returns `approved` with no keys. Add a `delivered` state.
9. **M/S** The app has three key formats (`searchhq_sk_`, `shq_admin_`, `srch_live_`) and two response helpers (`jsonOut` and `response.json`). Unify both.
10. **L/S** `routes/hq.ts` has smaller issues:
    - `request: any` throughout.
    - Route params are read as `param?.()` / `params?.code` rather than with `getParam`.
    - `https://searchhq.org` is hardcoded where `config.app.url` should be used.
    - Responses that carry secrets have no `Cache-Control: no-store`.
11. **M/M** `config/saas.ts` (uncommitted):
    - The meters are named `searches` and `dedicated_hours`, but overage entries reference `searchhq_searches`.
    - `dedicated_hours` is unlimited with no price.
    - Overage prices are fractional (`0.0015`). Check that this is valid for the price type.
    - Every plan is a hand-copied duplicate of `config/searchhq.ts` `pool.tiers`. Derive the plans from it.
12. **H/M** Plan features (`byoc_clusters`, `audit_log`, ...) are never enforced by any `feature:`, `can()` or `entitlements()` check. A free team can create clusters, and a test asserts that it can (`clusters-and-billing.test.ts:28`).

## 1. Security and tenant isolation

13. **H/S** `app/Actions/Cluster/ClusterStatusAction.ts:20`: the public `GET /api/status/{cluster}` falls back to `Cluster.where('slug', key)` across all teams.
    - Slugs are only unique per team, so `/api/status/prod` returns another team's cluster.
    - The response includes the hostname, region, version, AZs and consensus peers.
    - Deleted clusters still resolve.
    - Fix: accept the uuid only, return a redacted payload, and add `noindex` to `status/[cluster].stx`.
14. **H/S** `app/Support/clusters.ts:344,272`: the snapshot bucket (`searchhq-snapshots-${slug}`) and GCP `roleId` are built from the per-team slug, but bucket and role names are global. Two teams with a cluster named `prod` would share a bucket, and each team's IAM policy grants access to it. Include the team id or the uuid.
15. **M/M** `app/Support/zigSearchPool.ts:765-784`: suspending a namespace sets `max_*: 0`, which the in-memory mirror treats as unlimited. The engine key is not revoked, and the `.catch(() => {})` on line 780 hides failures while the DB says "suspended".
16. **M/S** `ArchiveProjectAction.ts:23-31`: the external engine suspend runs before API keys are revoked. If the engine call throws, the project is archived but its keys stay live. Revoke the keys first.
17. **M/S** `pool_namespaces.engine_admin_key` (migration 0175 line 11): the engine admin key is stored in plaintext. Encrypt it at rest.
18. **M/S** `app/Desktop/Agent.ts:21-59`: `/api/desktop/*` has no auth and aggregates every team's clusters, billing and alerts.
19. **M/S** `zigSearchPool.ts:621-623,973`: engine 401/403 responses are passed through with the engine's raw message, so the dashboard can treat them as an expired session. Map them to 502.
20. **M/S** `config/server.ts:143`: there is no CSP, although the dashboard displays admin API keys once.
21. **M/S** `config/cache.ts:22` and `config/queue.ts:134,140`: the cache and queue key prefixes are hardcoded as `stacks:*` on a shared Redis. `CACHE_PREFIX` is set in `cloud.ts` but never read.
22. **M/S** `config/cloud.ts:43`: SSH uses `hostKey: 'accept-new'`, and CI starts with empty known_hosts, so every deploy can be MITM'd. Pin the host key.
23. **M/S** `config/auth.ts:83,158,168`: `securityEvents`, the breached-password policy and `apiKeys.maxLifetime` are all commented out.
24. **L/S** `app/Support/apiKeys.ts:167`: the wildcard origin rule accepts public suffixes such as `https://*.co.uk`.
25. **L/S** `GetProjectPoolAction.ts:22`: the internal pool URL is exposed to every viewer.
26. **L/S** `config/logging.ts`: `scrub.keys: []`. Add `key`, `readKey`, `confirmCode`, `authorization` and `x-searchhq-api-key`.
27. **L/S** `config/realtime.ts:117`: CORS falls back to `localhost:3000` in production when `APP_URL` is unset.

## 2. Billing and metering

28. **H/M** Real search traffic is never metered. `recordSearchUsage` is only called from the dashboard playground, so free-tier caps, overage and spend caps never apply to API traffic. Fix: schedule a job that pulls per-namespace engine usage into `team_billings`.
29. **H/S** `billing.ts:167-196`: `recordSearchUsage` reads the count and then writes it back, so concurrent searches lose increments. Use an atomic `UPDATE ... SET monthly_searches = monthly_searches + ?`.
30. **H/S** `billing.ts:116,127`: the team-wide recorded dedicated hours are applied to every cluster. With 3 clusters, the team is billed 3x.
31. **M/M** `billing.ts:115,122`: clusters destroyed mid-period are not billed, and a resize re-prices the whole period. Keep a per-cluster usage ledger.
32. **M/M** `CreateClusterAction.ts:51-67`: clusters are marked `healthy` immediately, with a fake health check, even though nothing provisions them, and the invoice bills them hourly. There is no plan gate, no spend-cap check and no limit on clusters per team.
33. **M/S** `billing.ts:178`: the spend-cap projection ignores dedicated cluster cost.
34. **M/M** `billing.ts:50-61`: period rollover zeroes usage without persisting the old period. `ListInvoicesAction` never returns history.
35. **M/S** `billing.ts:47-75`: two concurrent first accesses both insert into `team_billings` and hit the unique constraint (a 500). The rollover can also run twice. Use `ON CONFLICT DO NOTHING` and a conditional update.
36. **M/S** `billing.ts:200-222`: once `paidTiersEnabled` is on, a plan upgrade needs no Stripe checkout. The plan is also written before the per-project namespace re-provisioning loop, so a failure mid-loop leaves the plan half-applied.
37. **M/S** `config/searchhq.ts:241`: `billing.manage` is granted to `['owner','billing']`, but the `team_members.role` CHECK constraint has no `billing` role. Admins cannot manage billing, and no test pins down this behaviour.
38. **M/S** `app/Support/opsAlerts.ts`: ops alerts never send email. They only log to an in-memory ring buffer per process. `capAlertSentAt` is set before the alert is "sent", so the alert is never retried.
39. **M/S** `PlaygroundSearchAction.ts:36-40`: the search runs before the quota is checked. Viewers (`keys.view`) can also run billable playground searches.
40. **M/S** `billing.ts:219,234`: audit writes on billing changes use `.catch(() => {})`.
41. **L/S** `routes/api.ts:87,90`: every viewer can read the billing summary and invoices. Add a `billing.view` permission.

## 3. Correctness and races

42. **H/S** `zigSearchPool.ts:199`: namespace names are `t{team}-{slug.slice(0,48)}`, so two projects whose slugs share their first 48 characters collide. The second project would mint an admin key on the first project's namespace and then return a 500. Build the name from the project id.
43. **H/S** `zigSearchPool.ts:628-631`: production silently falls back to the in-memory pool. `.env.production` has no `ZIG_SEARCH_POOL_URL` or `ZIG_SEARCH_POOL_ADMIN_KEY`, so customer data would live in a per-process `Map`. Fail at boot when `APP_ENV=production`.
44. **M/S** `zigSearchPool.ts:805-807` vs `656,669`: a `zs_mem_` key is never replaced once the pool goes live, so every request re-provisions and then fails auth.
45. **M/M** `zigSearchPool.ts:652-740`: concurrent namespace provisioning creates orphaned engine keys and triggers unique-constraint 500s.
46. **M/S** `CreateProjectAction.ts:25-26` and `CreateDefaultProject.ts:37-39`: the project is committed before the engine call. If the engine is down, the request returns a 500 but the project exists, and the default project is never set. Provision through a queued job instead.
47. **M/S** `zigSearchPool.ts:1065-1159`: the synonym and curation paths lack the `/v1` prefix that every other engine call uses.
48. **L/S** `zigSearchPool.ts:976`: `listDocuments` calls `JSON.parse` on NDJSON with no try/catch, and duplicates `engineFetch`.
49. **L/S** `zigSearchPool.ts:344`: the in-memory filter treats an unparsable clause as a match, which hides bugs in dev and tests.
50. **L/S** `ResizeClusterAction.ts`, `ReplaceClusterAction.ts` and `DestroyClusterAction.ts` have no status guard or intermediate states, so a concurrent resize and destroy both succeed.
51. **L/S** `CreateApiKeyAction.ts:33` and `RotateApiKeyAction.ts:31`: the key-count limit is check-then-act. Slug generation (`projects.ts:39`, `clusters.ts:198`) races the same way and runs one query per candidate.
52. **L/S** `RotateApiKeyAction.ts:35`: `previousKeyValidUntil` is computed separately rather than read from the stored `expiresAt`.
53. **L/S** `NotifyUser.ts:36`: `name` requires `min(5)`, so a user named "Ava" breaks the `user:created` listener.
54. **L/S** `app/Audit/log.ts:101`: the `LIKE 'api_key.%'` filter does not escape `_`.
55. **L/S** `backupDrill.ts:71-126` and `pool-and-dashboard.test.ts:163`: child processes use piped stdout and stderr that are never read, take random ports that can collide, and inherit the full `process.env`.
56. **M/S** `UpdateApiKeyAction.ts:19-21`: updates are not blocked for archived projects or suspended keys, while Create and Rotate are.

## 4. Validation and rate limits

57. **L/S** Several request fields are not validated:
    - The collection `id` field (`CreateCollectionAction.ts:18`).
    - Curation `includes` and `excludes` (`CurationsAction.ts`).
    - Playground `vector` and `hybrid` (`PlaygroundSearchAction.ts:32`).
    - Synonym term counts and lengths (`SynonymsAction.ts:33-36`).
58. **L/S** `UpsertDocumentsAction.ts`: there is no limit on payload bytes, only on document count.
59. **L/S** `routes/api.ts:76,79,53,51`: there are no rate limits on `/status/{cluster}`, `/demo/search`, the playground or document upserts.

## 5. Data model and migrations

60. **M/S** All tenant `team_id` columns are nullable (migrations 0171, 0174-0177). Because NULLs are distinct, the per-team unique indexes do not hold for those rows.
61. **M/S** `search_query_logs` stores raw query text (possibly PII) and is never pruned.
62. **L/S** There are no CHECK constraints on cluster or namespace `status`, `uuid` is nullable, and foreign keys have no `ON DELETE` behaviour.
63. **L/S** `AnalyticsAction`: add an index on `(project_id, collection, id)`.
64. **L/S** `Cluster.deletedAt` is a hand-rolled soft delete, filtered manually in 4 places. Use `useSoftDeletes`.
65. **L/S** `Cluster.ts:18`: `useActivityLog` plus `auditCluster` may log every change twice.

## 6. Performance

66. **M/M** `AnalyticsAction.ts:27-74`: it loads 5,000 ORM rows and aggregates them in JS, with no time window. Use SQL `GROUP BY` with `from` and `to`.
67. **L/S** These lists are unpaginated or filtered in memory:
    - `ListProjectsAction` (archived rows are filtered in JS).
    - `ListClustersAction`.
    - `ListApiKeysAction`.
    - `auditActors`.
    - `findTeamKey`, which scans every key including revoked ones.
68. **L/S** `GetProjectPoolAction` provisions the namespace twice, and `team-settings.ts:44,57` calls `activeProjects` twice.
69. **L/S** `HostedElementsAction.ts:87`: element files are read synchronously on every request. Use `Bun.file` or an in-memory cache.
70. **L/M** `dashboard/index.stx:62-92`: the overview makes N+1 requests, fetching every key of every project just to count them. The cluster count is also gated behind `keys.view`.
71. **L/M** `layouts/default.stx:23`: the 69KB elements bundle loads as a second serial request on every page, and `SiteSearch.stx` inlines about 50 palette items per page. Lazy-load the bundle on first open.

## 7. Frontend: broken pages and SEO

72. **H/S** `resources/views/pricing.stx`: the page has no `@extends('default')` or `@section`. This was lost in commit 922271a. The main conversion page renders with no header, footer, title, meta, canonical or OG tags.
73. **H/S** `config/app.ts:39-42`: the sitemap's `include: []` leaves out every dynamic page: 29 feature pages, 11 doc pages, and the compare and migrate pages. Generate the list from `resources/data/*`.
74. **H/S** `partials/head.stx:32,37`: `canonicalPath` defaults to `/`, so pages that omit it canonicalize to the homepage and inherit its JSON-LD.
75. **M/S** `og:image` is `/og-card.svg`, which social networks do not render. Ship a 1200x630 PNG.
76. **L/S** `public/robots.txt:3`: `Disallow: /dashboard/` does not match `/dashboard`. The file also overrides the generated robots.txt.
77. **L/M** Structured data is thin. JSON-LD prices are hardcoded, and there is no FAQPage or BreadcrumbList markup.
78. **L/S** The "Compare" nav link is only marked active on `/compare/typesense`.

## 8. Frontend: marketing copy vs. the product

79. **H/L** There are two product catalogs:
    - Marketing sells Free / Hobby $19 / Pro $29 / Business $99 as BYOC flat fees.
    - Billing implements free / starter $29 / growth $99 / scale $299 shared-pool tiers.
    - Someone who signs up for "Pro" never sees "Pro" in the dashboard.
    - Pick one model and render both from a single source.
80. **H/S** The free tier is advertised as 100k docs and 100k searches (pricing, index, `llms.txt`, FAQ), but the config says 50k and 50k.
81. **H/M** A -20% annual billing toggle is advertised, but no annual price exists. `register.stx` also drops the `?plan=` and `&billing=` parameters.
82. **M/M** Price literals are hardcoded in 8 or more places. The client-side estimator in `pricing.stx:106-186` duplicates `estimatePricing()` and has already drifted from it.
83. **M/S** `pricing.stx:230` tells SearchHQ users to run `buddy hq:connect bughq`, which names the wrong product.
84. **M/S** The native API auth header is documented two ways: `x-searchhq-api-key` (OpenAPI, the client, the demo) and `Authorization: Bearer` (the docs, the playground).
85. **L/S** The key prefix placeholder is `shq_pub_` in the UI copy, but the real prefix is `searchhq_pk_`.
86. **H/M** `status/index.stx` and the footer hardcode "All systems operational" and 30 green uptime bars. Drive these from real health data or remove them.
87. **M/S** Status badges are always green, whatever the status: `dashboard/clusters.stx:313` and `status/[cluster].stx:33,44`.
88. **L/S** Copy issues:
    - `benchmarks.stx` says "Live benchmarks" although the data comes from a recorded run.
    - The verify email page is missing a period (`email/verify.stx:103`).
89. **M/S** There are no Privacy or Terms pages or links, and registration asks for no consent.

## 9. Frontend: dashboard UX

90. **H/S** `dashboard/clusters.stx:332-334`: Delete, Replace and Resize run on a single click.
91. **H/S** `dashboard/collections.stx:260`: "Drop" deletes a whole index with no confirmation. Use type-to-confirm.
92. **M/S** Synonym, curation and document deletes are unconfirmed and ignore the response (`relevance.stx`, `collections.stx:279`).
93. **M/S** Load failures render as empty data ("No collections yet") in the collections, playground, relevance and analytics pages. `analytics.stx:86` goes fully blank.
94. **M/S** `billing.stx:169`: "Switch plan" takes effect with no confirmation and no price delta.
95. **M/M** No page passes `shell` to the layout, so the user menu shows "?" and the mobile drawer has no team switcher.
96. **M/S** `audit.stx:23-27`: the filter has no `cluster.*` or `billing.*` options.
97. **M/S** Snippets hardcode `pool.searchhq.org` and a placeholder collection name. Generated curl wraps JSON in single quotes, so it breaks on queries containing `'`.
98. **L/S** Playground facet chips build unquoted filter values.
99. **L/S** The Collections and Relevance forms are not permission-gated, so viewers only find out from API errors.
100. **M/S** `native/Main.stx:12-21` never checks `res.ok`, so a 401 shows up as a cluster alert.

## 10. Frontend: accessibility

101. **H/S** `relevance.stx`: 10 inputs and selects have only a placeholder, no label.
102. **H/M** The `search-palette` and `search-box` web components have no combobox ARIA (`role`, `aria-expanded`, `aria-activedescendant`). Each `option` wraps a `<button>`, and the live region re-reads the whole list on every keystroke.
103. **M/S** The palette does not restore focus when it closes.
104. **M/S** The pricing toggles use `role="radiogroup"` with plain buttons that have no `aria-checked`. The sliders announce step indexes rather than values.
105. **M/S** The demo tabs have no `aria-selected` or tabpanel, the toggles have no `aria-pressed`, and the result count is not in a live region.
106. **M/M** `SiteHeader.stx`: the Features mega-menu opens on `:focus-within`, so Tab walks through 29 links. It does not close on Escape and has no `aria-expanded`.
107. **M/S** `tokens.css:88,174`: `--shq-color-fg-subtle` fails contrast (about 2.9:1 and 3.4:1) and is used for real text.
108. **L/S** Smaller issues:
    - The resize select has no label.
    - `benchmarks.stx` has a `<p>` inside a `<dl>`.
    - `<th>` elements have no `scope`.
    - Usage bars have no `progressbar` role.
    - `⌘K` is shown on Windows.
    - There are 32 uses of 9-10px text.

## 11. Frontend: search and robustness

109. **M/S** `demo.stx` and `HomeLiveSearch.stx` fetch on every keystroke, with no debounce, no abort and no sequence guard, so responses can arrive out of order. Errors are ignored.
110. **M/S** The empty-state "Try enabling stemming" button toggles stemming off when it is already on.
111. **M/S** `CodeSample.stx:46`: the Copy button breaks on any snippet that contains `'`, because `encodeURIComponent` does not escape it.
112. **L/S** `search-client.ts:143-157`: highlighting runs on already-escaped HTML, so queries like `lt` and `amp` corrupt entities.
113. **L/M** Search is implemented 4 times (`demo.stx`, `HomeLiveSearch.stx`, `search-box.stx`, `search-palette.stx`). Consolidate it in `search-client.ts` and use the site's own `<searchhq-search-box>`.
114. **L/S** The elements contain hand-drawn SVG icons (in shadow DOM; document this as an exception), and the spinner is not gated on reduced motion.

## 12. Code quality and dead code

115. **L/S** Dead or unmounted code:
     - `routes/v1.ts`, `routes/buddy.ts` and `routes/hq-provision.ts` are not in the route registry (verify).
     - `snapshotCollection` and `keyCan` are used only in tests.
     - `Mail/SubscriptionConfirmation.ts` is unused and falls back to `hello@stacksjs.com`.
     - `SendWelcomeEmail` exists as both an action and a job.
     - `resources/emails/order-confirmation.stx` is unused.
     - About 752KB of scaffold images in `public/images/` are unused.
     - `cloud/Dockerfile` is broken.
116. **L/S** The `ProjectRef` inline type is repeated 19 times, and stemming and edit-distance logic is duplicated between the demo and the pool.
117. **L/S** `SynonymsAction` and `CurationsAction` are declared `method: 'GET'` but also handle PUT and DELETE. Split them.
118. **L/S** Permission names do not match what they guard: `keys.view` gates projects, clusters and collections, and `members.manage` gates settings.
119. **L/M** Error shapes are inconsistent (`{error}`, `{message}`, `response.error`, `HttpError`). A quota hit is a 429, which collides with rate limiting; use 402 or 409. Partial upsert failures return 200. Raw model rows leak `id` and `team_id`.
120. **L/M** There are 35 uses of `any`, and engine responses are not validated at the boundary.
121. **L/S** Hardcoded values that belong in config:
     - `https://searchhq.org`.
     - The connect TTL.
     - The engine timeout.
     - Backup retention, DNS TTL, the CIDR range and port 8108.
     - The default cluster version `'0.1.1'`, which duplicates the config value.
122. **L/S** `clusters.ts:608`: `replicationLagMs` is invented (2 or 12), and `checkedAt` falls back to the current time.
123. **L/M** Fetch helpers (`call`, `loginRedirect`, `message`) are re-implemented on the audit, keys, members and projects pages instead of using `SettingsApi`. About 85 raw colors bypass the design tokens.

## 13. Tests

124. **H/M** Cross-tenant tests cover reads only. Add a 404 matrix for writes: collections, documents, synonyms, curations, analytics, cluster mutations and spend cap.
125. **H/M** There are no tests at all for `routes/hq.ts`, `routes/hq-provision.ts`, `Desktop/Agent.ts`, `NotifyUser`, `SendWelcomeEmail` or the mailers.
126. **M/S** The role matrix leaves out `clusters.manage` and `billing.manage`, and does not test viewer writes. The `verified` middleware on key create and rotate is never tested.
127. **M/S** Live tests hardcode `/Users/chris/Code/Libraries/zig-search/...` and `return` early when it is missing, so CI shows them passing without running them. Use `ZIG_SEARCH_BIN` and `it.skipIf`.
128. **M/S** Some tests check source text rather than behaviour (`definePageMeta` in the dashboard and auth tests). Add HTTP redirect tests.
129. **M/S** Route wiring is never tested. Actions are called directly, so nobody checks that `/api/health` and `/searchhq-elements.js` are reachable.
130. **L/S** Assertions such as `toBeLessThan(300)` pass on the wrong success code. Assert exact statuses.
131. **L/S** Tests depend on each other's order:
     - The spend-cap cleanup is not in a `finally`.
     - A shared project is archived by the last test.
     - One `it` covers a whole cluster lifecycle.
132. **L/S** `s6-s8-hardening.test.ts:110` hardcodes `ops@searchhq.org`, so the test fails when `SEARCHHQ_OPS_EMAIL` is set.
133. **L/S** The web-component test needs gitignored build output, so a fresh checkout fails.
134. **L/M** The OpenAPI test only checks that 3 paths exist. Validate the spec against the registered routes.

## 14. CI, deploy and tooling

135. **M/S** The perf budgets claim to block merges, but no CI job runs them.
136. **M/S** Three workflows run `setup-bun` with no version, while `package.json` pins Bun 1.4.4.
137. **M/S** `buddy-bot.yml` runs an unpinned `bunx @buddysh/buddy` with write permissions.
138. **M/S** `load.yml` has several problems:
     - No `permissions` block and no timeout.
     - Inputs are interpolated into the shell.
     - It load-tests production into its own rate limit.
     - Its p95 target is unrealistic.
     - The fetch has no timeout.
139. **M/S** There is no post-deploy smoke check, although `deploy.yml` and `cloud/deploy-script.ts` both say to add one.
140. **M/M** CI only runs on SQLite while production is Postgres. Tests also do not wait for the security scan.
141. **L/S** `typecheck:views` (stx) is not run in CI. Actions are pinned by tag rather than SHA. Each job repeats the full install, and the cache key ignores `pantry.lock`. `.github/stale.yml` does nothing.
142. **M/S** Production env vars that do nothing or are missing:
     - `APP_DEBUG` and `LOG_LEVEL` are set but never read (the config reads `DEBUG`, and the log level is hardcoded).
     - `DB_DATABASE` and `DB_USERNAME` are not set, so they default to `stacks`.
     - There are no BugHQ, LogHQ or Stripe keys.
143. **M/S** `.env.example` is missing `ZIG_SEARCH_POOL_*`, `SEARCHHQ_OPS_EMAIL`, `SEARCHHQ_HQ_DB`, `CDN_ORIGIN_SECRET`, `APP_DOMAIN`, `CACHE_*` and `REDIS_*`.
144. **H/M** `app/Scheduler.ts` schedules nothing. It should run:
     - Billing rollover and finalization.
     - Usage sync.
     - The backup drill.
     - Pruning of query logs, connect sessions and sync events.
     - Cluster health polls.

     It also handles only SIGINT, not SIGTERM.
145. **L/S** Packaging and metadata:
     - `@actions/expressions` is unused, and `rimraf` is undeclared.
     - Version pinning is mixed.
     - The `make:database` script is misnamed.
     - The app name is "Searchhq" where it should be "SearchHQ", and `config/app.ts` has an empty description.
146. **L/M** `README.md` is the scaffold template, and `CHANGELOG.md` is empty after 81 commits with no tags.
147. **L/S** `deploy`: both sites run `bun install` in the same root when they start, and may race.
