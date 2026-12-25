import type { QueueConfig } from '@stacksjs/types'
import { env } from '@stacksjs/env'

/**
 * Where jobs wait. In production that is the database, read by the workers in
 * config/cloud.ts; in development and tests a job runs where it is dispatched.
 */

const driver = String(env.QUEUE_DRIVER || (env.APP_ENV === 'production' ? 'database' : 'sync'))

export default {
  enabled: true,

  default: driver as 'sync' | 'database',

  connections: {
    sync: {
      driver: 'sync',
    },

    database: {
      driver: 'database',
      table: 'jobs',
      queue: 'default',
      retryAfter: 90,
    },
  },

  failed: {
    driver: 'database',
    table: 'failed_jobs',
  },

  worker: {
    concurrency: 5,
    shutdownTimeout: 30_000,
  },
} satisfies QueueConfig
