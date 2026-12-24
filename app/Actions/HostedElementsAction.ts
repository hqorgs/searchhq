import { existsSync, readFileSync } from 'node:fs'
import { extname, resolve } from 'node:path'
import process from 'node:process'
import { Action } from '@stacksjs/actions/runtime'
import { response } from '@stacksjs/router'

const PUBLIC_ROOT = resolve(process.cwd(), 'public')
const ELEMENTS_ROOT = resolve(PUBLIC_ROOT, 'elements')

const SAFE_SEGMENT = /^[a-z0-9][a-z0-9._-]{0,120}$/i

const MIME_BY_EXT: Record<string, string> = {
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
}

function corsHeaders(contentType: string, immutable: boolean): Record<string, string> {
  return {
    'Content-Type': contentType,
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept',
    'Cross-Origin-Resource-Policy': 'cross-origin',
    'Timing-Allow-Origin': '*',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': immutable
      ? 'public, max-age=31536000, immutable'
      : 'public, max-age=300, stale-while-revalidate=86400',
  }
}

/** Bundles that never change, kept after the first read. The few committed revisions are all there can be. */
const pinned = new Map<string, Uint8Array<ArrayBuffer>>()

function fileBytes({ path, immutable }: { path: string, immutable: boolean }): Uint8Array<ArrayBuffer> {
  const bytes = pinned.get(path) ?? new Uint8Array(readFileSync(path))
  if (immutable)
    pinned.set(path, bytes)
  return bytes
}

export function resolveHostedElementFile(pathname: string): { path: string, contentType: string, immutable: boolean } | null {
  if (pathname === '/searchhq-elements.js') {
    const target = resolve(PUBLIC_ROOT, 'searchhq-elements.js')
    return existsSync(target) ? { path: target, contentType: MIME_BY_EXT['.js']!, immutable: false } : null
  }
  if (pathname === '/elements/manifest.json') {
    const target = resolve(ELEMENTS_ROOT, 'manifest.json')
    return existsSync(target) ? { path: target, contentType: MIME_BY_EXT['.json']!, immutable: false } : null
  }
  const match = /^\/elements\/([^/]+)\/([^/]+)$/.exec(pathname)
  if (!match)
    return null
  const [, revision, file] = match
  if (!revision || !file || !SAFE_SEGMENT.test(revision) || !SAFE_SEGMENT.test(file))
    return null
  if (revision.includes('..') || file.includes('..'))
    return null
  const target = resolve(ELEMENTS_ROOT, revision, file)
  if (!target.startsWith(`${ELEMENTS_ROOT}/`) || !existsSync(target))
    return null
  const contentType = MIME_BY_EXT[extname(file).toLowerCase()]
  if (!contentType)
    return null
  return { path: target, contentType, immutable: true }
}

export default new Action({
  name: 'HostedElementsAction',
  description: 'Serve hosted @searchhq/elements Web Component bundles and SRI manifest with CORS and immutable CDN caching',
  method: 'GET',

  handle(request) {
    const method = String(request.method || 'GET').toUpperCase()
    if (method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: corsHeaders('text/plain; charset=utf-8', false),
      })
    }

    const url = new URL(request.url, 'http://localhost')
    const resolved = resolveHostedElementFile(url.pathname)
    if (!resolved) {
      return response.json({ error: 'Hosted element asset not found' }, {
        status: 404,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Cache-Control': 'no-store',
        },
      })
    }

    const bytes = fileBytes(resolved)
    return new Response(method === 'HEAD' ? null : bytes, {
      status: 200,
      headers: {
        ...corsHeaders(resolved.contentType, resolved.immutable),
        'Content-Length': String(bytes.byteLength),
      },
    })
  },
})
