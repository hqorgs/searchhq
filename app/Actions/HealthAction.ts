import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { basename, resolve } from 'node:path'
import process from 'node:process'
import { Action } from '@stacksjs/actions/runtime'
import { response } from '@stacksjs/router'
import type { ServiceChecks } from '../Support/serviceHealth'
import { checkServices, lastCheckAt, searchWorks } from '../Support/serviceHealth'

const STARTED_AT = Date.now()

function readHostedElementsSummary(): { name: string, version: string, revision: string | null, gzip_bytes: number | null } {
  try {
    const manifestPath = resolve(process.cwd(), 'public/elements/manifest.json')
    if (existsSync(manifestPath)) {
      const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
      const bundle = Array.isArray(manifest?.files)
        ? manifest.files.find((f: { path?: string }) => String(f.path || '').endsWith('/bundle.js'))
        : null
      return {
        name: String(manifest?.name || '@searchhq/elements'),
        version: String(manifest?.version || '0.1.0'),
        revision: manifest?.revision ? String(manifest.revision) : null,
        gzip_bytes: bundle?.gzipBytes ? Number(bundle.gzipBytes) : null,
      }
    }
  }
  catch {}
  return { name: '@searchhq/elements', version: '0.1.0', revision: null, gzip_bytes: null }
}

/** The commit this process runs: a release's folder has its name. None in development. */
function releaseCommit(): string | null {
  const folder = basename(realpathSync(process.cwd()))
  return /^[0-9a-f]{7,40}$/.test(folder) ? folder : null
}
const COMMIT = releaseCommit()

/** One answer serves every monitor for this long, so polling cannot load the database. */
const CHECK_TTL_MS = 5000
let latest: { at: number, checks: Promise<ServiceChecks>, jobsRanAt: Promise<Date | null> } | null = null

export function resetHealthChecks(): void {
  latest = null
}

function current(): NonNullable<typeof latest> {
  if (!latest || Date.now() - latest.at > CHECK_TTL_MS)
    latest = { at: Date.now(), checks: checkServices(), jobsRanAt: lastCheckAt().catch(() => null) }
  return latest
}

/**
 * - `down` (503): no database, so nothing works.
 * - `degraded` (200): accounts and the dashboard work, searches or the
 *   background jobs do not.
 * - `operational` (200).
 *
 * The deploy and monitors read this. The box's own liveness probe must not: it
 * restarts what fails, and a restart does not bring a database back
 * (config/cloud.ts gives it `/robots.txt`).
 */
export default new Action({
  name: 'HealthAction',
  description: 'Public JSON health endpoint for deploys, uptime monitors and the status page',
  method: 'GET',

  async handle() {
    const { checks: asked, jobsRanAt } = current()
    const [checks, ranAt] = await Promise.all([asked, jobsRanAt])
    const status = checks.database !== 'ok' ? 'down' : searchWorks(checks.search) && checks.cache === 'ok' ? 'operational' : 'degraded'
    const payload = {
      ok: status === 'operational',
      service: 'searchhq',
      status,
      commit: COMMIT,
      checks,
      // The minute the scheduler and the queue worker last did their work.
      jobs_ran_at: ranAt?.toISOString() ?? null,
      timestamp: new Date().toISOString(),
      uptime_seconds: Math.max(0, Math.floor((Date.now() - STARTED_AT) / 1000)),
      elements: readHostedElementsSummary(),
      capabilities: {
        protocols: ['native-v1', 'typesense', 'meilisearch'],
        stemming_languages: ['en', 'fr', 'de', 'es', 'pt', 'it', 'nl'],
        consensus_modes: ['single-writer', 'raft-3', 'raft-5'],
        vectors: ['int8-hnsw', 'binary-hnsw', 'hybrid-rrf'],
      },
    }

    return response.json(payload, {
      status: status === 'down' ? 503 : 200,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
        'Cross-Origin-Resource-Policy': 'cross-origin',
        'Cache-Control': 'no-store',
      },
    })
  },
})
