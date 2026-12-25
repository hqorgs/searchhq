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

- The search pool, which is installed separately (see [Search pool](#search-pool)). Without it every search operation answers 503.
- `COMMSHQ_KEY`, for password resets, invitations and notices. `./buddy hq:connect commshq --env production` writes it, and each deploy checks the sending domain.

`/api/health` says whether the database, the cache and the search pool answer, and which commit is running.

A release that fails its smoke check is put back by itself. For a fault the check did not see, run the Deploy workflow by hand with the action "roll back": it puts the previous release back. Revert the commit as well, because the next green push to `main` ships again. Migrations stay as they are; they only ever add.

## Backups

Production dumps its database every night and before each deploy, and `./buddy db:backup` takes a dump by hand. Those dumps stay on the database's own machine.

The copies outside it are made by the HQ host, for every app on it: `hq-db-backup.timer` runs ts-backups (`/opt/ts-backups/run-hq-backup.ts`) at 03:30 UTC and uploads the database and the newest copy of the search data to the shared backup bucket in S3, under `db-backups/<day>/`. They are kept for a year. To take one by hand, on the host:

```bash
sudo bun /opt/ts-backups/run-hq-backup.ts --only searchhq,searchhq-pool
```

A `.sql.zst` file is a plain dump: unpack it with `zstd -d` and load it into an empty database with `psql`. Operators are told when no copy has left the server for 26 hours.

`searchhq-restore-drill.timer` restores the uploaded database into a scratch one on the host every Sunday, and an alert is sent when that has not worked for eight days. `scripts/pool/restore-drill.sh`, run on the host as root, installs it. To run it now: `sudo systemctl start searchhq-restore-drill`, on a day whose backup has been uploaded.

`./buddy db:restore-test` restores the newest dump into a scratch database and compares the row counts. CI does the same on Postgres for every push.

## Search pool

The engine behind `https://pool.searchhq.org` runs on the production host as `searchhq-pool.service`, and the app's own deploys never restart it. Install or update it with:

```bash
bun run scripts/pool/deploy.ts
```

That installs the zig-search commit named by `ZIG_SEARCH_REF` in `.github/workflows/ci.yml`, so production runs what the tests ran against. GitHub's Engine workflow builds it. Add `--rotate-key` to replace the root key; the app picks up the new one by itself.

It listens twice, on loopback. Port 8118 is the app's and the only one that takes the root key. Port 8120 is meant for the proxy: whatever only the owner may ask for is refused there. The proxy moves to it (`config/cloud.ts`) once an engine that listens there is installed. When an update does not answer, the engine before it is put back with its own service file.

The data lives on a filesystem of its own, in `/data/searchhq/pool.img`, so the pool cannot fill the disk it shares. Monitoring warns at 70% and again at 85%. To grow it to 2 GB, on the host:

```bash
sudo fallocate -l 2G /data/searchhq/pool.img
dev=$(findmnt -no SOURCE /data/searchhq/pool)
sudo losetup -c "$dev" && sudo resize2fs "$dev"
```

`searchhq-pool-backup.timer` copies the data every night, opens the copy with an engine to check it, and keeps the newest three in `/data/searchhq/backups`. The newest is also uploaded (see [Backups](#backups)). To put one back, on the host:

```bash
sudo systemctl stop searchhq-pool
sudo mv /data/searchhq/pool/data /data/searchhq/pool/data.before
sudo tar -C /data/searchhq/pool -xzf /data/searchhq/backups/pool-<time>.tar.gz
sudo systemctl start searchhq-pool
```

Delete `data.before` once searches answer. Both copies must fit, so grow the filesystem first if it is more than half full.

## Status page

`/status` checks every service, shows the last 90 days and lists incidents, which people can follow at `/status.xml`. When search fails three checks in a row an incident opens by itself, and it ends when search works again. Write about anything else on the host, in the directory of the running release:

```bash
./buddy incident:open "Sign-in is slow" --service database --message "Signing in can take a minute. We are looking into it."
./buddy incident:update "The database has more memory now. We are watching it." --status monitoring
./buddy incident:update "Sign-in is as fast as before." --status resolved
```

`./buddy incident:list` shows the ids, which `--id` takes when more than one is open.

## Alerts

Outages, a filling pool, an old backup and failed jobs are mailed to `SEARCHHQ_OPS_EMAIL` and, if `ALERTS_DISCORD_WEBHOOK_URL` is set, posted to Discord.
