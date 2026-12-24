# SearchHQ

Hosted search built on [zig-search](https://github.com/zig-utils/zig-search). It answers three APIs (its own, Typesense's and Meilisearch's) from a shared pool, or from a dedicated cluster in the customer's own cloud account.

This repository is the control plane: the site, the dashboard, and the API for accounts, projects, keys and billing. It is a [Stacks](https://stacksjs.com) application.

Searches do not pass through it. Customers' apps talk to the engine directly, with keys this app registers there. The app reads each project's search counter back for billing.

## Getting started

You need [Bun](https://bun.sh) 1.4 or later.

```bash
bun install
cp .env.example .env
./buddy key:generate
./buddy migrate
./buddy dev
```

Without a search node, development keeps indexes in memory and loses them on restart. To use a real one, build zig-search, start it, and set `ZIG_SEARCH_POOL_URL` and `ZIG_SEARCH_POOL_ADMIN_KEY` in `.env`.

`./buddy doctor` checks your setup if anything does not start.

## Everyday commands

| Command | What it does |
|---|---|
| `./buddy dev` | Start the development servers |
| `./buddy generate:migrations` | Write migrations for changed models |
| `./buddy migrate` | Apply pending migrations |
| `bun run test` | Run the test suite |
| `bun run typecheck` | Type check the app and its tests |
| `bun run typecheck:views` | Type check the `.stx` templates |
| `./buddy lint` | Lint, and `./buddy lint:fix` to fix what can be fixed |
| `./buddy build:web-components` | Build the hosted search widget into `public/elements` |
| `./buddy list` | Every other command |

Some tests run against a real engine. Point `ZIG_SEARCH_BIN` at a zig-search binary of the commit `.github/workflows/ci.yml` names, or they are skipped.

## Where things live

| Path | What is there |
|---|---|
| `config/searchhq.ts` | Plans, quotas, cluster sizes and prices, key rules, and what each team role may do |
| `app/Support/pool/` | Everything said to the engine, and the in-memory stand-in |
| `app/Billing/` | Metering, invoices, spend caps and notices |
| `app/Support/clusters.ts` | Plans for dedicated clusters |
| `app/Hq/`, `routes/hq.ts` | `buddy hq:connect` and the usage API for other HQ apps |
| `routes/api.ts` | The dashboard's API, with the permission and plan each route needs |
| `resources/views/` | The site, the docs and the dashboard |
| `resources/components/elements/` | The search widget customers embed |
| `resources/native/` | The Mac app |

A file under `app/` or `resources/` replaces the framework default of the same path. The defaults are in `storage/framework/defaults`, a link into `node_modules`.

## Deploying

A green CI run on `main` deploys to production (`.github/workflows/deploy.yml`, `config/cloud.ts`). `.env.example` describes every setting. Production needs at least:

- `ZIG_SEARCH_POOL_URL` and `ZIG_SEARCH_POOL_ADMIN_KEY`. Without them every search operation answers 503.
- Credentials for a mail provider, for password resets, invitations and notices.
- `DB_BACKUP_DESTINATION`, for example `s3://my-bucket/searchhq`.

`/api/health` says whether the database and the search pool answer.

## Backups

Production dumps its database every night and before each deploy, and `./buddy db:backup` takes a dump by hand. Without `DB_BACKUP_DESTINATION` the dumps stay on the database's own machine and are lost with it.

`./buddy db:restore-test` restores the newest dump into a scratch database and compares the row counts. CI does the same on Postgres for every push.
