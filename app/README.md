# App

A file here replaces the framework default of the same path in `storage/framework/defaults/app/`.

- `Actions/`: one file per request the API answers.
- `Support/`: what the actions share, such as projects, keys, clusters and the audit log. `Support/pool/` is the only code that talks to the engine.
- `Billing/`: metering, invoices, spend caps and notices.
- `Hq/`: SearchHQ as a service other HQ apps connect to.
- `Jobs/`: work done on the queue. `Scheduler.ts` says which run on a schedule.
- `Listeners/`: what happens after a sign-up.
- `Middleware/`: `plan:<feature>`, which holds a route to the plans that include it. What each role may do is in `Support/team-permissions.ts`.
- `Models/`: the tables. Migrations are generated from them.
