# SearchHQ improvement backlog (audits 2026-12-19, 2026-12-23, 2026-12-24 and 2026-12-25)

Items 1-147 come from the 2026-12-19 audit, 148-289 from the 2026-12-23 one, 290-341 from the 2026-12-24 one and 342-398 from the 2026-12-25 one.
The first read-only audit covered the backend, the frontend, and tests, config and CI. Overlapping findings have been merged.
Each entry gives a severity (H/M/L), a rough effort (S/M/L) and where the problem is.
The top findings in each section were checked by hand against the code.

---

## Audit 2026-12-25

Three passes over the live release: the backend with a real engine, operations on the production server (read only), and every page in a browser. Unless it is listed under "Still open", an item is done.

### Done

**Would have failed in production**

342. Deleting an account and downloading its data write to a table that Postgres did not have. CI found it once more suites ran there.
343. An admin key could make snapshots, dumps and keys on the engine, and so fill the disk every customer shares.
344. Restoring a backup of the search data brought deleted projects back, with keys that worked.
345. Rotating the engine's root key together with an upgrade cut the app off from it. The key now changes last.
346. An engine that was already down made every deploy roll back. The deploy now compares with the state before.
347. Only the engine's health check was tested on the build production runs. The contract, key, docs and widget tests run on it now.

**Accounts, teams and keys**

348. A member could end up in no team, and so locked out.
349. Deleting a team could refuse after everything in it was already erased.
350. A misspelled restriction made a key without that restriction. Unknown fields are refused.
351. Two rotations at once made two keys, and a rotated key kept the old end date.
352. Projects restored at once could pass the plan's limit.
353. The first project connected through HQ becomes the team's default.
354. The welcome email was the framework's. It is ours now and says what to do first.
355. An expired verification link offers to sign in, and the page notices when the address was verified elsewhere.

**Billing**

356. A misspelled field removed the spend cap or the billing address.
357. A plan changed in the first minutes of a month was applied to the month before, and a Free team at last month's limit was refused in the new one.
358. An engine that restarted between two reads billed searches twice.
359. The texts say what happens at the limit: searching in the dashboard stops, API searches keep working. They no longer offer plans that cannot be bought.
360. Saving the cap or the address no longer clears what is typed in the other form.
361. Billing shows where the month's searches are heading, and when the included ones run out.

**Operations**

362. An alert nobody received is sent again, and Redis is checked with the other services.
363. One slow webhook receiver held up billing, key revocation and the health check. Webhooks have their own worker.
364. A short outage of a receiver lost its log entries. They are sent once the webhook is switched on again, and each only once.
365. Backups are kept for each of the last three days, not for the last three runs.
366. The health check names the commit that runs, and a release can be rolled back from GitHub.
367. The status page counted search as failed before there was an engine.
368. Indexes for deleting teams and for pruning logs.

**Dashboard**

369. Escape closed the dialogs that show a new key, webhook secret or recovery codes once. Recovery codes can be copied and downloaded.
370. Deleting a synonym or curation and rotating a webhook secret ask first.
371. Filters typed for one API were sent to the other when the playground's mode changed.
372. The analytics page lost its collection menu after choosing a collection without searches.
373. The audit log's date picker shows the dates of a shared link and clears them.
374. Messages on long pages stay in view. A failed team switch is shown after the menu closed.
375. New clusters start with a single writer. Raft is called experimental there too.

**Site, docs and widgets**

376. The quickstart leads to a search box in a page, on the shared pool, and the home page starts there.
377. The widgets search any collection, filter by numbers, and keep results, focus and language. All attributes are documented.
378. The benchmark page shows how many matches each engine found and says which numbers cannot be repeated.
379. The calculator's memory and disk come from the recorded run.
380. Pages for unknown engines, features and docs say so and are not indexed. There is a page at `/compare`.
381. Borders, links and the accent colour have enough contrast.
382. The first code samples, the estimate and the migration script are in the page as served, not only once scripts run.
383. Fonts were downloaded again on every page load.
384. The API description lists each field, query parameter and refusal of the dashboard's endpoints. A test reads the actions to keep it so.

**Finished after the audit, with the items of 2026-12-24 that were still open**

389. The hosted widget can report what visitors search for and open, if the site's owner turns it on. Analytics shows it by day, with the searches that found nothing. It is off by default, and terms that look like an email address are not kept.
390. Management keys: a script can create projects, keys and collections. A key belongs to a team, has one of three roles, and the audit log names it. There is a guide at `/docs/management-api`.
391. A collection can be copied, also to another project.
392. A team can require two-factor sign-in.
393. Presets and stopwords have a page in the dashboard, with the aliases.
394. A form makes a filtered key for one customer, in the browser.
395. The status page lists incidents, with a feed at `/status.xml`. One opens by itself when search fails.
396. Invoices carry a company name, address and tax number, and can be printed.
397. The tests run in two halves, and the CI jobs share their setup.
398. The unused code is gone.

### Still open

**Belongs in another repository**

385. zig-search: dropping a namespace leaves its snapshots and dumps on disk. Keys can no longer make them (343), so only older ones are affected. Fixed on the branch `namespace-hosting`, whose CI has not passed yet.
386. zig-search: an upgrade stops search for everybody while it restarts. The same branch lets a stopping server answer what it has taken; the gap itself stays.
387. Stacks: files under `/assets/` are sent `no-store`, which 383 works around for the fonts by keeping them in `public/`. Fixed on a branch.
388. Stacks: migrations wait for a lock without a limit, and every query on the table waits behind them. Fixed on a branch.

**Kept as it is, on purpose**

- 390: a management key cannot see members, billing or settings. Those stay with people who sign in.

---

## Audit 2026-12-24

Three passes over the backend, the frontend and operations, followed by using every dashboard page signed in, on a desktop and a phone size. Unless it is listed under "Still open", an item is done.

### Done

**Search in production**

290. zig-search `c444cdf` runs at `pool.searchhq.org` (this closes 43 and 148). It has a 1 GB disk image of its own, so a full index cannot fill the server. The README says how to grow it.
291. The search data is backed up every night, and the restore was tried.
323. The database and the search data are uploaded to S3 every night, by the job that backs up every app on the server (this closes 172). Operators are told when that stops.
292. Operators are told about an outage of search or the database, a filling disk, an old backup, failed jobs and webhooks that switched themselves off.
293. Namespaces and keys the engine lost are noticed and made again. Archiving, revoking and deleting finish once an engine that was down answers.
294. The deploy checks the live site, a scheduled check watches it from outside, and health says when a background job last ran.

**Accounts, projects and keys**

295. Deleting an account left its projects, keys and documents live without an owner. It now erases them, on the engine too.
296. Teams and archived projects can be deleted for good.
297. An account page: name, email, password, sessions, two-factor sign-in, data download and deletion.
298. A limit on projects per plan (3, 10, 50 and 200), without which the Free plan's other limits meant nothing.
299. Keys have exact permissions. A key for collections could manage keys on the engine.
300. Rotating a key during its overlap made a key that died with the old one.
301. Teams are emailed 14 and 3 days before a key expires.
302. A team's first project becomes its default.
303. Accepting the terms at sign-up was not recorded.

**Billing**

304. Searches the engine refuses in the playground are not billed.
305. Searches made just before the end of a month are billed in that month.
306. Everything an engine counted since a restart is billed, also when it passed the old count.
307. A spend cap left over from a paid plan can be raised or removed.
308. Notices can go to a billing address.
309. A notice is tried for a day when the mail service is down, not three minutes.
310. Operators hear about a Free team at three times its limit.
311. The overage shown is worked out from the searches, never an old stored figure.
312. Two clusters planned at once cannot pass the team's limit.

**Dashboard and widgets**

313. The audit log records changes to search data and downloads, and says which project was renamed, archived or restored. Its filter offers those events.
314. Imports continue after a lost connection. Collections show their schema. A search can be shared by its address.
315. Billing shows plan limits and invoice lines, and the overview leads to a first search.
316. Collections no longer scroll sideways on phones, and the Revoke button is not cut off.
317. The widgets say what is wrong with a key or collection, take a limit and a link to all results, and highlight what the engine matched.

**Site, security and tests**

318. Pages enforce a content security policy. It had only been reported, and nothing read the reports.
319. Cloudflare adds a script that measures visits, which the privacy page does not mention. The policy blocks it. Turning it off in Cloudflare would stop the reports it causes.
320. Docs for the whole API, plan limits and moving from Algolia. Clusters of several nodes are called experimental, as the engine's own README does.
321. The preview image is smaller, and there is a touch icon.
322. More raw SQL runs on Postgres in CI. The documentation and billing tests no longer depend on their order.

**Finished on 2026-12-25**

334. Aliases have a page in the dashboard, so a site can move to a new version of a collection.
335. A collection's fields can be changed, and documents deleted by filter.
336. The synonyms and curations of a collection can be exported and imported.
337. Webhooks announce limit warnings and closed invoices, and each address chooses what it gets. Invoices older than 24 months can be paged through.
338. The dashboard finds a document by its id.
340. Keys and projects are counted in the database.
341. The in-memory engine that tests use has the limits of the real one.

### Still open

**Needs a decision, an account or money**

324. The production server's system disk is 90% full.
325. The app runs as root on a server shared with other apps. Turning on isolation in ts-cloud changes how every release starts, so it needs a quiet moment and a way back.
326. The off-site database backup was restored once by hand, on 2026-12-24. `scripts/pool/restore-drill.sh` installs a weekly restore, and the app can alert when it stops passing. It still has to be run on the server, and `SEARCHHQ_RESTORE_STAMP` set after the first restore that passed.
327. The site shows no way to contact anybody until `SEARCHHQ_CONTACT_EMAIL` is set.

**Belongs in another repository**

328. zig-search: a failed search through the API is counted, and so billed.
329. zig-search: every use of a scoped key costs work in proportion to all keys that begin alike, and ours all do.
330. zig-search: no quota in bytes, no "last used" for keys, and no highlights in the native API. The last two are on the branch `namespace-hosting`, as are 328 and 329.
331. Stacks: the page server sets the CSRF cookie without `Secure`; the API server sets it right.
332. Stacks: the sign-in card has an empty binding, which the content policy reports on three pages.
333. ts-cloud: the memory limit of a queue worker is ignored. Fixed on a branch, as are 331 and 332.
339. zig-search: the engine's admin paths cannot be blocked at the proxy. A rule for `/v1/keys` was tried and taken back, because the engine answers `//v1/keys` and `/v1/%6beys` as well. The branch `namespace-hosting` gives the engine a second port for them, which the proxy never sees.

---

## Audit 2026-12-23: start here

This pass rechecked items 42-147 and added items 148-289. The descriptions below are from before the work; "Progress" says what is left.

How sure each new item is:
- **[ran]**: reproduced by running the code, a live zig-search engine, or a request to the public site.
- **[read]**: the code (or config, or CI log) was checked by hand.
- No mark: found by reading in one pass. Confirm it before fixing.

What was run: typecheck (passes), all unit and feature tests, `stx typecheck` (140 errors), and the app's engine requests and docs samples replayed against a real zig-search binary. The tests ran on framework 0.75.883, not the locked 0.75.888, because the repo's `node_modules` is empty and the disk was nearly full.

### Progress

Everything in this file is done, except what this section lists. Items 48-70 were compared with the code once more at the end; the others were checked when they were done.

**Needs somebody with access to production or the accounts**

| Item | What is missing |
|---|---|
| 153 | Credentials of a mail provider. Mail is queued and a worker sends it, but nothing accepts it yet. |
| 135 | Branch protection on `main`. |
| 142 | BugHQ and LogHQ keys. |
| 189-205 | Building and signing the Mac app. Its screens were tested by driving the compiled views. |
| 287 | A data processing agreement and a subprocessor list. Both need facts this repository does not hold: the legal entity and the hosting company. `security.txt` appears once `SEARCHHQ_CONTACT_EMAIL` is set. |
| 288 | A first release. The changelog page, its feed and the footer link appear with it. |

**Belongs in zig-search**

- 154: limits on a key's origins and IP addresses. The dashboard refuses them until the engine enforces them. This, 155 and 163 are on the branch `namespace-hosting`.
- 155: synonyms and curations apply to searches through the Typesense API only.
- 163: a document cannot have the id `..`.

**Kept as it is, on purpose**

- 54: `_` in the audit log's `LIKE` can match any character, but no recorded action differs only there.
- 60, 62: `team_id` stays nullable and `status` has no CHECK. The framework generates these columns, Postgres migrations here may only add, and the app sets both itself in every place it writes them.
- 64: `Cluster.deletedAt` is read by billing for the cluster's last hour, which soft deletes would hide.
- 67: `findTeamKey` and the key list read one project's keys, which are few.
- 144: the backup drill tests the engine, so CI runs it on every push rather than the app server on a schedule. Nothing provisions clusters yet, so there are none to poll.
- 175: the encrypted `engine_admin_key` needs 114 of its 256 characters, and ISO dates stored as text sort and compare correctly.

**Found and fixed along the way**

- Changing a collection through the engine's Typesense or Meilisearch API could cost it its vectors, stemming and id field when it was made through the native API, as the dashboard does. Fixed in zig-search `c444cdf`; older engines still do it.
- Account names and emails were sent to a search engine nothing uses.
- The search boxes on /docs and /features had no height, so nobody could see them.
- The dashboard showed "Unprocessable Entity" instead of the reason a request was refused.
- 98 borders used a colour that does not exist.
- Every cluster change was in the audit log twice.

### Fix first

This is the order the work was done in, and describes the state before it.

| # | Problem | Items |
|---|---|---|
| 1 | Production has no search engine. `pool.searchhq.org` has no DNS record, and with no engine URL set the app keeps customer indexes in process memory, so a restart loses them. | 148, 43 |
| 2 | CI on `main` has failed since 2026-12-21, so tests are skipped and 19 commits have not shipped. The Deploy workflow still shows green. | 149-151 |
| 3 | Password reset and other queued mail never goes out in production, and no mail driver is configured. | 152, 153 |
| 4 | Customer API keys do not work for search: the engine has never heard of them. | 154 |
| 5 | Against the real engine, synonyms, curations, playground facets, the documented auth header and the backup drill all fail. | 155-159 |
| 6 | Renaming a project and reusing its old name breaks the new project for good. | 165 |
| 7 | The database has no backup off its own host. | 172 |
| 8 | Before paid plans open: skipped months are never billed, and a downgrade erases the month. | 176, 177 |
| 9 | The desktop app reports "healthy" whatever happens, and its Settings window is broken. | 189-193 |
| 10 | The dashboard says it took a final snapshot before deleting a cluster. It did not. | 206 |

Items 150, 151, 157, 158, 192 and 193 are small and mostly mechanical, so they are a good first batch.

### Production, CI and deploy

148. **H/M** **[ran]** Production has no search engine behind it.
     - `pool.searchhq.org` does not resolve, yet the docs, key snippets and playground curl all send customers there.
     - Neither `.env.production` nor `config/cloud.ts` sets `ZIG_SEARCH_POOL_URL` or `ZIG_SEARCH_POOL_ADMIN_KEY`, and `isLivePool()` has no production guard. A value set by hand on the host is the one thing this could not rule out.
     - `/register` is open, so a real sign-up can index data that disappears on the next restart.
     - Fix: deploy the engine and its DNS, refuse to boot in production without it, and until then close sign-up or label it a preview.
149. **H/S** **[ran]** CI has failed on every `main` run since 5e4c37d (2026-12-21). Lint fails, so Test is skipped and `deploy` is skipped, but the Deploy workflow still reports success. 19 commits are unshipped, including the billing ledger fix e67c2de. Make Deploy fail or notify when CI was red, and stop Test depending on Lint.
150. **H/S** **[read]** The lint failure is 47 errors. The log does not label them, but exactly 47 `stx/require-for-key` reports appear, so adding `:key` to those loops should clear it. The other 4,790 are warnings, mostly HTML indent and attribute count.
151. **H/S** **[ran]** More failures are waiting behind lint:
     - `s6-s8-hardening.test.ts:100` does not expect the new `Settings` screen.
     - `desktop-appearance.test.ts:38` does not expect the new theme fields.
     - `accounts/projects.test.ts:107` gets 403 instead of 201 when a member creates a project in a team they switched to. Recheck this on the locked framework version; it may be a real bug.
152. **H/S** **[read]** No queue worker runs in production. The last deploy log says queued jobs, "password reset and other framework emails included, will be accepted and never run". Add `queues: [{ connection: 'database', queue: 'emails,default' }]` to the main site in `config/cloud.ts`.
153. **H/S** **[read]** `.env.production` sets a mail sender but no mailer or provider keys, so verification, invitation and ops-alert mail should fail too. Send one test message to confirm.

### Search engine integration

154. **H/M** **[ran]** `searchhq_sk_` and `searchhq_pk_` keys exist only in the app's database. The engine answers 401 to them. The engine's `POST /keys` with `X-Namespace` accepts a chosen key value, actions, collections and expiry, so register each key on create, rotate, edit, revoke and archive. Origin and IP limits have no engine support and need work there.
155. **H/M** **[ran]** Every synonym and curation call returns 404. The app calls `/collections/{c}/synonyms` and `/overrides`; the engine has `/synonym_sets` and `/curation_sets`. This replaces item 47: adding `/v1` would not help.
156. **H/S** **[ran]** Playground searches with facets return 400. The app sends an array and the engine wants a comma-separated string. The facets that come back are also a different shape from what the page expects.
157. **H/S** **[ran]** The documented `x-searchhq-api-key` header returns 401 and is not in the engine's CORS list (`search-client.ts:278`, `OpenApiAction.ts:17`, `demo.stx:58`). Use `Authorization: Bearer` or `X-API-Key`.
158. **H/S** **[ran]** The backup drill can never pass. It sends an absolute path, and the engine accepts only a snapshot name.
159. **H/M** **[ran]** Several docs samples fail when pasted:
     - Quickstart `facets` as an array and `"split": true` return 400.
     - `serve --stem` prints usage and exits, and `serve` needs an admin key the docs omit.
     - `/v1/snapshots` is a 404.
     - The `hybrid` example silently runs a plain text search.
160. **M/S** **[ran]** Hits have no top-level `id`, `score` is an object, and there is no `took_ms`, so the playground shows blanks (`playground.stx:278-279`).
161. **M/S** **[ran]** Collection names containing `.` or longer than 64 characters pass the app's validation and are refused by the engine.
162. **M/S** The playground's `fields` option and the widget's Stem toggle are ignored by the engine.
163. **L/S** **[ran]** On the engine, deleting a document whose id is `..` drops the whole collection, because the path normalises. Reject such ids in the app and fix the engine.
164. **H/M** **[ran]** The in-memory fallback accepts what the real engine refuses, which is why the tests missed all of the above. Run one contract suite against a real engine in CI, docs samples included, and fail when the binary is missing.

### Data safety and correctness

165. **H/S** **[ran]** Create "Shop", rename it, then create "Shop" again: the second project returns 500 and stays broken, because the namespace is built from the slug. On a live engine it would also mint an admin key on the first project's namespace. Build the name from the project id.
166. **H/S** **[read]** The AWS policy customers are given claims to be scoped to tagged machines, but allows `ec2:TerminateInstances` and `ssm:SendCommand` on `*` (`clusters.ts:252-284`).
167. **H/S** The instance catalog looks wrong: AWS `m7g` sizes and DigitalOcean `g-8vcpu-32gb` are sold with twice their vCPUs, `c3-standard-16` does not appear to exist on GCP, and DigitalOcean has no zones to spread across. This is from memory, so check the provider docs.
168. **M/S** **[ran]** The audit log records the same value for "from" and "to" on cluster resize and replace, because the row is updated first.
169. **M/S** **[read]** Raft peer counts change silently: asking for 3 gives 4 (`clusters.ts:375-378`), at a higher price.
170. **M/M** Two tabs on different teams: saving a spend cap in the first tab changes the team chosen in the second. Send the expected team id and refuse a mismatch.
171. **L/S** Replace accepts a version downgrade or a version that does not exist.
172. **H/S** **[read]** `DB_BACKUP_DESTINATION` is not in `.env.production`, so dumps stay on the database's own host.
173. **M/M** Nothing tests a Postgres restore. The drill covers three made-up search documents.
174. **M/M** Migration checks compare table names only, so a missing Postgres column passes CI. `users` already differs: name, email and password are nullable in SQLite and required in Postgres.
175. **L/S** Smaller schema gaps: `INTEGER` columns pointing at `BIGSERIAL` ids, `clusters.project_id` and `teams.default_project_id` without foreign keys, dates stored as text in Postgres, `engine_admin_key` possibly too short for its encrypted value, and a duplicate unique index in migration 0180.

### Billing (mostly dormant until paid plans open)

176. **H/M** **[ran]** Months nobody touches are never billed. A cluster running since August produced one bill, for August; September to November were lost. Close every elapsed period in a loop, on a schedule.
177. **H/S** **[ran]** Downgrading erases the month: a $305.00 Scale bill becomes $0 after switching to Free.
178. **M/S** **[ran]** Every resize starts a new billed hour. Ten minutes with three resizes billed four hours.
179. **M/S** **[read]** The usage sync moves its counter before it bills, so an error in between loses those searches.
180. **M/S** **[read]** Sync failures are logged as info and the job still succeeds, so an unreachable engine means unmetered use that nobody hears about.
181. **M/S** **[read]** Two simultaneous calls can open two billing segments for one cluster, both charged. Add a unique index on open segments. A re-price also closes and reopens without a transaction.
182. **M/S** **[ran]** The engine counts searches on missing collections, and the sync bills them.
183. **L/S** Searches between the last sync and archiving a project are never billed.
184. **L/S** A failed analytics write turns a successful, billed playground search into a 500.
185. **L/S** `recordSearchUsage` loads every usage segment ever on each search.
186. **L/S** The `dedicated_hours` column is only ever written as 0.
187. **M/S** Customers get no warning at 80% or 100% of a limit, and Billing looks normal while searches are being refused. The period dates are not shown either.
188. **M/M** **[read]** Analytics only counts playground searches, so it says nothing about real traffic, but the page tells people to search through the API to fill it.

### Desktop app

189. **H/M** **[read]** `NativeAgent.ts` answers "healthy" with zeros whenever the server fails, refuses or times out. Pass the real status through.
190. **H/M** **[ran]** The app can never show real data. It asks searchhq.org for `/api/desktop/*`, which returns 404 there because nothing registers `app/Desktop/Agent.ts`.
191. **H/L** There is no way to sign in, although the app says "Sign in via Settings".
192. **H/S** **[read]** `Settings.stx` lost its `./desktop-sync` import in 9c7b199 but still calls seven of its functions, so the window should fail as it opens.
193. **H/S** **[ran]** `Settings.stx:218-292` uses `lightId` and `darkId`, which do not exist. The names are `lightThemeId` and `darkThemeId`. `stx typecheck` reports it.
194. **H/S** "Launch at login" calls bridge functions that do not exist and flips back off without a message. Following macOS light and dark changes has the same problem.
195. **M/M** Six appearance settings are saved and never applied, including "Pin to Dark".
196. **M/S** **[read]** The status headline looks only at alerts, so it says "All Search Systems Operational" while loading, when unreachable and when a cluster is degraded.
197. **M/S** **[read]** Data loads once at launch and never refreshes. A failed refresh leaves old numbers up with no timestamp.
198. **M/M** The menu-bar item described in the config is not built, and nothing reads its settings.
199. **M/S** **[read]** The agent forwards its local session cookie to searchhq.org on every refresh.
200. **M/S** **[read]** "sub-25ms routing" is a hardcoded claim shown beside live status.
201. **M/S** The hourly compute figure includes clusters that are still provisioning and are not billed.
202. **L/S** The Status, Usage and Alerts screens cannot be reached from the app.
203. **L/S** Icon buttons have no accessibility labels, refresh has no busy state, and clusters are keyed by name, which is not unique.
204. **L/S** Settings shows em-dashes ("Light Mode"/"Dark Mode ... Active"), lists "Sidebar icons" twice, and reports version 1.0.0 when it does not know the version.
205. **L/S** Dead code: four exports in `desktop/appearance.ts`, a duplicate `launch-lockup.png`, and `resources/functions/{counter,dark}.ts`.

### Dashboard

206. **H/S** **[read]** Cluster messages claim work that never happened: "Deleted ... after final snapshot", "Completed blue/green replacement", "Resized", "Provisioned". The actions only update the database.
207. **M/M** **[read]** The Clusters page says to connect a cloud account, and no screen or route accepts one.
208. **H/S** **[read]** In Analytics, if the new project fails to load, the previous project's numbers stay under its name.
209. **M/S** Switching projects quickly can show project A's collections under project B, and Drop then goes to B. Ignore late responses.
210. **M/S** **[read]** The audit log drops a filter change made while it is loading, so the list does not match the filter.
211. **M/S** The audit log's "System" filter leaves out the rows labelled System.
212. **M/S** The overview shows zeros and "No projects yet" when its requests fail.
213. **M/S** **[read]** Owners are told to transfer ownership in Settings, which has no such control. There is also no way to leave a team.
214. **M/S** Viewers see the full key and playground forms and are refused only after filling them in.
215. **M/S** Indexing ignores failed rows, so "Indexed 0 document(s)" shows as a success.
216. **M/S** Only the first 25 documents can be browsed.
217. **M/S** Document delete uses `doc.id`, which is wrong for collections with a different id field.
218. **M/S** **[read]** A facet chip replaces the whole filter instead of adding to it, and old results stay after changing collection.
219. **M/S** **[read]** API keys opens on the newest project, not the default one the settings promise. The choice is also lost between Collections, Playground and Analytics.
220. **M/S** A curation does not show what it pins or hides, and saving over an existing id replaces it without warning.
221. **M/S** Cluster sizes show no price before Provision, and the hourly rate is returned but never shown.
222. **M/S** A provisioning cluster stays that way until a manual reload, and node dots are always green.
223. **M/S** Analytics caps at 5,000 rows and shows that as the total, with no date range.
224. **M/S** Sign-out goes to the login page even when it failed and the session is still live.
225. **M/S** With a failed load, the team switcher says "Loading..." forever.
226. **L/S** Rotating with no overlap says the old key still works, when it is already revoked.
227. **L/S** Rotate stays enabled at the 50-key limit, where it always fails.
228. **L/S** Resize is enabled when the size has not changed, and writes an audit entry.
229. **L/S** Stale notices and errors stay on screen beside new ones (Members, Relevance).
230. **L/S** Billing and Audit log appear in the menu for roles that cannot open them, and Free teams are told to create a cluster.

### Public site: claims and docs

231. **H/S** **[read]** `/api/health` always says "operational" without checking the database or the engine. Production returns it now, with no engine behind it.
232. **M/S** **[read]** The status page is hardcoded, and `web-component.test.ts:84` asserts that text, so fixing the page breaks the test (extends 86).
233. **M/S** **[read]** The demo is presented as live zig-search but searches 16 documents in a JavaScript array.
234. **M/S** Features are marked "Available now" while paid tiers are switched off.
235. **M/S** Pricing says searches are refused at the limit. API searches are not.
236. **M/S** The FAQ says queries never pass through SearchHQ servers, although the shared pool is one.
237. **M/S** Benchmark numbers on the page conflict with its own recorded run, and `compare/[engine].stx:229` names a script that does not exist.
238. **M/S** Compare pages promise a "flat fee" while billing is per node-hour.
239. **M/S** The estimator quotes sizes its own check says do not fit.
240. **M/M** The Meilisearch migration script posts the wrong shape, imports nothing and stops at 10,000 documents.
241. **M/S** Docs show response fields that do not exist, and three samples leave out authentication.
242. **M/M** The OpenAPI spec covers 8 paths. Generate it from the routes.
243. **L/S** Feature pages still describe shipped work in the future tense, and the JSON-LD high price is wrong.

### Search widgets

244. **M/S** Pressing `/` while typing in the palette wipes the query.
245. **M/S** Customers' search boxes ship with the demo's suggestions.
246. **M/S** Choosing no shortcut still takes over Cmd+K.
247. **M/S** Enter while composing Japanese, Chinese or Korean text selects a result.
248. **M/S** A full endpoint URL gets the search path added twice.
249. **M/S** Errors and invalid responses appear as "0 results".
250. **M/S** The URL check refuses relative links and accepts `/\evil.com`.
251. **M/S** Results are buttons, so they cannot be opened in a new tab.
252. **M/S** The search input has no accessible name or focus outline, and its small text makes iOS zoom in.
253. **M/S** Search history has no opt-out.
254. **M/M** `stx typecheck` finds 113 errors in the two widgets, mostly undeclared members, and CI does not run it.
255. **L/S** The docs promise integrity hashes that the snippets do not include.

### Public pages

256. **M/S** The demo shows its "no results" state before anything loads and after a failure.
257. **M/S** CLI connect reports every error as an invalid link.
258. **L/S** The docs sidebar stacks above the content on phones.
259. **L/S** Failed copies are silent, and the browser theme color ignores the site's own toggle.

### Deploy, tests and tooling

260. **M/S** **[read]** Rollback runs only when the deploy fails. A timeout cancels the job, which can leave the site and the API on different versions.
261. **M/M** Rollback never reverts the schema, and no migration has a way back.
262. **M/S** **[read]** A manual deploy skips CI and accepts any branch, and the production environment has no protection rules.
263. **M/S** The staging and development deploy options are not set up.
264. **M/S** **[read]** A good commit is skipped if `main` has moved on. If the newer commit fails CI, neither ships.
265. **M/S** Buddy Bot fails about half its runs because it may not open pull requests. The workflow passes `BUDDY_BOT_TOKEN`, the tool asks for `BUDDY_TOKEN`, and neither secret exists.
266. **M/M** Preview deploys would run pull-request code with the deploy key and DNS tokens on the shared host. It is inactive only because the secrets are unset.
267. **M/S** Production has no error tracking, remote logs or alert address. Ops alerts also live in one process's memory and vanish on restart.
268. **L/S** **[read]** The shared host has twice its memory promised out (62.7 GB of 31.5 GB).
269. **L/S** **[read]** Files written to `storage/app` are dropped at each deploy. Check whether anything writes there.
270. **L/S** CI loads the encrypted production env as "development" and prints a warning for every key.
271. **M/S** The role tests leave out the `billing` role.
272. **M/S** One billing test should fail in the first two hours of each month (`billing-metering.test.ts:134-145`).
273. **L/S** A real Stripe key in a developer's `.env` stays active during tests.
274. **L/S** `bunfig.toml` says `buddy test` runs only unit and feature tests. It runs all of them.
275. **L/S** `.env.example` cites three config files that do not exist and defaults to Meilisearch.
276. **L/S** Scaffold leftovers: "My Custom CLI", `hello@example.com`, a missing `docs/` folder and untranslated `en.yml` and `de.yml`.
277. **L/S** Regions are listed twice in `config/searchhq.ts` and can drift apart.
278. **L/S** `config/cloud.ts:24` still says nothing has been deployed.

### Features worth building

279. Log API searches from the engine, with date range and collection filters, so Analytics describes real traffic.
280. "Add synonym" and "Pin result" directly from a zero-result query or a playground hit, with a before and after preview.
281. Bulk import (NDJSON or CSV) with an error report per row, and collection export.
282. Email customers at 80% and 100% of searches, documents and spend cap.
283. Audit log CSV export and webhook.
284. Widget attributes for filters, facets and scoping.
285. Full-text docs search, language tabs, and samples that run in CI.
286. Real status history built from health checks.
287. Trust pages: `security.txt`, a data processing agreement and a subprocessor list.
288. A changelog with RSS, generated from releases.
289. A desktop connect flow with a real menu-bar status item (joins 191 and 198).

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
47. **M/S** `zigSearchPool.ts:1065-1159`: the synonym and curation paths lack the `/v1` prefix that every other engine call uses. **Correction 2026-12-23:** the paths themselves do not exist on the engine, so `/v1` is not the fix. See 155.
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
