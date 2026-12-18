import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import process from 'node:process'
import { Action } from '@stacksjs/actions/runtime'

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

export default new Action({
  name: 'HealthAction',
  description: 'Public JSON health and capability endpoint for uptime monitors and /status live probes',
  method: 'GET',

  handle() {
    const payload = {
      ok: true,
      service: 'searchhq',
      status: 'operational',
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
      status: 200,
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
