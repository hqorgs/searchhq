import type { CloudConfig } from '@stacksjs/types'
import type { CloudConfig as TsCloudConfig } from '@stacksjs/ts-cloud'
import { env } from '@stacksjs/env'

const APP_SLUG = 'searchhq'
const APP_DOMAIN = env.APP_DOMAIN || 'searchhq.org'

// The shared HQ host runs every HQ app, so each takes its own pair of loopback
// ports: MapsHQ has 3000/3008, StatusHQ 3050/3058, PredictHQ 3070/3078.
const WEB_PORT = 3080
const API_PORT = 3088
/** PORT in scripts/pool/provision.sh. */
const POOL_PORT = 8118
/** PUBLIC_PORT there: customers' requests, never the root key. */
const POOL_PUBLIC_PORT = 8120

/** How the app, its worker and its API reach the pool, and where its root key is kept. */
const POOL_ENV = {
  ZIG_SEARCH_POOL_URL: `http://127.0.0.1:${POOL_PORT}`,
  ZIG_SEARCH_POOL_ADMIN_KEY_FILE: '/etc/searchhq/pool.key',
  // Watched by the job that runs every minute (app/Support/watch.ts).
  ZIG_SEARCH_POOL_DATA_PATH: '/data/searchhq/pool',
  ZIG_SEARCH_POOL_BACKUP_STAMP: '/data/searchhq/backup-ok',
  SEARCHHQ_OFFSITE_BACKUP_STAMP: '/data/searchhq/offsite-ok',
  SEARCHHQ_RESTORE_STAMP: '/data/searchhq/restore-ok',
}

/**
 * The SearchHQ control plane (plan S0): the site, the dashboard and the
 * account API, deployed as a tenant of the shared HQ host (`attachTo: 'hq'`),
 * which provides Postgres and Redis. It holds accounts, projects, keys and
 * billing only.
 *
 * The shared pool is a zig-search node of its own on the same host, installed
 * by `bun run scripts/pool/deploy.ts`, never by a release of this app: a
 * release must not restart it, and two of them must never open one data
 * directory. Customers' search requests reach it at pool.searchhq.org without
 * passing through this app; the app itself talks to it on loopback. Without a
 * pool, production refuses every search operation with a 503 (`poolMode` in
 * app/Support/pool/runtime.ts). Dedicated clusters will be separate machines.
 */
export const tsCloud: TsCloudConfig = {
  project: {
    name: APP_SLUG,
    slug: APP_SLUG,
    region: 'us-east-1',
  },

  stateDir: 'storage/cloud',

  cloud: {
    provider: 'ssh',
    // Deploy onto the shared HQ production host (`hq-production-app`).
    attachTo: 'hq',
  },

  ssh: {
    hosts: [{ host: '184.197.11.148', user: 'ubuntu' }],
    // Strict: the keys are committed in storage/cloud/ssh/known_hosts, so a
    // deploy refuses a host that presents any other key. A rebuilt server needs
    // that file updated (ssh-keyscan, checked against the provider console).
    hostKey: 'pin',
    // The deploy user is not root: remote scripts run through `sudo -n`.
    sudo: true,
  },

  mode: 'server',

  environments: {
    production: {
      type: 'production',
      deployBranch: 'main',
      region: 'us-east-1',
      variables: {
        APP_ENV: 'production',
        NODE_ENV: 'production',
        LOG_LEVEL: 'info',
        DB_CONNECTION: 'postgres',
        CACHE_DRIVER: 'redis',
        QUEUE_DRIVER: 'database',
        CACHE_PREFIX: 'searchhq:cache',
        DB_POOL_MAX: '5',
      },
    },
  },

  infrastructure: {
    compute: {
      instances: 1,
      size: 'small',
      disk: {
        size: 20,
        type: 'ssd',
        encrypted: true,
      },
      webServer: 'rpx',
      proxy: {
        engine: 'rpx',
        onDemandTls: true,
        onDemandTlsEmail: `hello@${APP_DOMAIN}`,
        cdn: {
          provider: 'cloudflare',
          secret: process.env.CDN_ORIGIN_SECRET || undefined,
          cloudflare: {
            cache: {
              documentEdgeTtl: 0,
              bypassPaths: ['/api', '/dashboard', '/admin', '/login', '/register', '/logout', '/billing', '/status'],
            },
            skipOriginProbe: true,
          },
        },
      },
    },

    appDatabase: {
      engine: 'postgres',
      name: APP_SLUG,
      username: APP_SLUG,
      password: env.DB_PASSWORD,
      port: 5432,
    },

    dns: {
      provider: 'cloudflare',
      domain: APP_DOMAIN,
      registrar: {
        provider: 'porkbun',
      },
      zone: {
        ssl: 'strict',
        alwaysUseHttps: true,
        minTlsVersion: '1.2',
        tieredCache: 'smart',
      },
    },
  },

  sites: {
    main: {
      root: '.',
      path: '/',
      domain: APP_DOMAIN,
      start: 'bun node_modules/@stacksjs/buddy/dist/serve-entry.js',
      port: WEB_PORT,
      framework: 'stacks',
      memoryHigh: '256M',
      memoryMax: '512M',
      preStart: [
        'bun install --frozen-lockfile',
        'bun node_modules/@stacksjs/buddy/dist/cli.js migrate',
        // `migrate` succeeds with nothing to apply, so check it built what the
        // models need (app/Commands/MigrateVerify.ts); a failure here keeps
        // the previous release live.
        'bun node_modules/@stacksjs/buddy/dist/cli.js migrate:verify',
        // Ensure operators listed in config/auth.ts `admins` exist (verified)
        // and hold the admin role; grants-only and idempotent on every deploy.
        'bun node_modules/@stacksjs/buddy/dist/cli.js seed:admins',
      ],
      // A release that cannot reach its database is put back.
      healthCheck: { path: '/api/health' },
      // Restarting does not fix a database, so liveness only asks whether this
      // process still answers.
      liveness: { path: '/robots.txt' },
      // What runs the jobs the app dispatches. Production queues every job to
      // the database, password reset and verification emails included, and
      // with no worker they are accepted and never run. Emails have a worker of
      // their own, so a password reset never waits for a slow engine, and so
      // have webhooks, because a receiver may take ten seconds to answer. A
      // worker is given as long to stop as its longest job may run: one that is
      // killed leaves its lock, and the job is skipped until that ends.
      // `memory` restarts a worker between jobs once it uses more than that many
      // MB. A fresh one already takes up to about 280, so 256 could restart it
      // after every job.
      queues: [
        { connection: 'database', queue: 'emails', processes: 1, timeout: 120, tries: 5, memory: 512, stopWaitSecs: 60 },
        { connection: 'database', queue: 'default', processes: 1, timeout: 240, tries: 5, memory: 512, stopWaitSecs: 250 },
        { connection: 'database', queue: 'webhooks', processes: 1, timeout: 60, tries: 5, memory: 512, stopWaitSecs: 60 },
      ],
      // Runs app/Scheduler.ts: usage metering and namespace provisioning.
      scheduler: true,
      env: {
        APP_ENV: 'production',
        NODE_ENV: 'production',
        PORT: String(WEB_PORT),
        PORT_API: String(API_PORT),
        API_URL: `http://127.0.0.1:${API_PORT}`,
        ...POOL_ENV,
      },
    },

    api: {
      root: '.',
      domain: `api.${APP_DOMAIN}`,
      start: 'bun node_modules/@stacksjs/actions/dist/serve/api.js',
      port: API_PORT,
      memoryHigh: '256M',
      memoryMax: '512M',
      preStart: ['bun install --frozen-lockfile'],
      healthCheck: { path: '/api/health' },
      liveness: { path: '/api/openapi.json' },
      env: {
        HOST: '127.0.0.1',
        ...POOL_ENV,
        PORT_API: String(API_PORT),
        APP_ENV: 'production',
        NODE_ENV: 'production',
      },
    },

    // Routed and given a certificate here; run by scripts/pool/provision.sh.
    pool: {
      domain: `pool.${APP_DOMAIN}`,
      proxyTo: `127.0.0.1:${POOL_PUBLIC_PORT}`,
    },

    www: {
      domain: `www.${APP_DOMAIN}`,
      redirect: `https://${APP_DOMAIN}`,
    },
  },
}

const config: CloudConfig = {}

export default config
