import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import process from 'node:process'
import { Action } from '@stacksjs/actions/runtime'
import { db } from '@stacksjs/database'
import type { PoolHealth } from '../Support/zigSearchPool'
import { poolHealth } from '../Support/zigSearchPool'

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

type DatabaseHealth = 'ok' | 'unreachable'

async function databaseHealth(): Promise<DatabaseHealth> {
  try {
    await db.selectFrom('teams').select(['id']).limit(1).execute()
    return 'ok'
  }
  catch {
    return 'unreachable'
  }
}

/** One answer serves every monitor for this long, so polling cannot load the database. */
const CHECK_TTL_MS = 5000
let latest: { at: number, checks: Promise<{ database: DatabaseHealth, search: PoolHealth }> } | null = null

export function resetHealthChecks(): void {
  latest = null
}

function currentChecks(): Promise<{ database: DatabaseHealth, search: PoolHealth }> {
  if (!latest || Date.now() - latest.at > CHECK_TTL_MS)
    latest = { at: Date.now(), checks: Promise.all([databaseHealth(), poolHealth()]).then(([database, search]) => ({ database, search })) }
  return latest.checks
}

/**
 * - `down` (503): no database, so nothing works.
 * - `degraded` (200): accounts and the dashboard work, searches do not.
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
    const checks = await currentChecks()
    const searchWorks = checks.search === 'ok' || checks.search === 'in_memory'
    const status = checks.database !== 'ok' ? 'down' : searchWorks ? 'operational' : 'degraded'
    const payload = {
      ok: status === 'operational',
      service: 'searchhq',
      status,
      checks,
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

    return new Response(JSON.stringify(payload, null, 2), {
      status: status === 'down' ? 503 : 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
        'Cross-Origin-Resource-Policy': 'cross-origin',
        'Cache-Control': 'no-store',
      },
    })
  },
})
