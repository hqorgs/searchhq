import process from 'node:process'
import { config } from '@stacksjs/config'
import { HttpError } from '@stacksjs/error-handling'

export const ENGINE_FETCH_TIMEOUT_MS = 10_000

export interface PoolRuntimeOverride {
  url: string
  adminKey: string
}

let runtimeOverride: PoolRuntimeOverride | null = null

export function configurePoolRuntime(override: PoolRuntimeOverride | null): void {
  runtimeOverride = override
}

export function getPoolRuntime(): PoolRuntimeOverride {
  if (runtimeOverride)
    return runtimeOverride
  return {
    url: String(config.searchhq.pool.url || '').replace(/\/+$/, ''),
    adminKey: String(config.searchhq.pool.adminKey || ''),
  }
}

export async function engineFetch(path: string, init: RequestInit & { apiKey: string }): Promise<any> {
  const { url } = getPoolRuntime()
  const headers = new Headers(init.headers)
  headers.set('Authorization', `Bearer ${init.apiKey}`)
  if (!headers.has('Content-Type') && init.body !== undefined)
    headers.set('Content-Type', 'application/json')

  const res = await fetch(`${url}${path}`, {
    ...init,
    headers,
    signal: init.signal ?? AbortSignal.timeout(ENGINE_FETCH_TIMEOUT_MS),
  })
  const text = await res.text()
  let parsed: any = null
  try {
    parsed = text ? JSON.parse(text) : {}
  }
  catch {
    parsed = { raw: text }
  }
  if (!res.ok)
    throw engineError(res.status, parsed?.message || parsed?.error || `zig-search returned HTTP ${res.status}`)
  return parsed
}

/**
 * An engine failure as the API's caller should see it. A 401 or 403 means the
 * control plane's own engine key was refused, never that the caller's session
 * ended, so it is a 502 (a dashboard would otherwise sign the user out) with
 * none of the engine's wording. Engine 5xx are 502 too; other 4xx keep their
 * meaning (404, 409, 422, 429).
 */
export function engineError(status: number, message: string): HttpError {
  if (status === 401 || status === 403)
    return new HttpError(502, 'The search engine refused the request. Try again shortly.')
  if (status >= 400 && status < 500)
    return new HttpError(status, message)
  return new HttpError(502, message)
}

/**
 * - `live`: a zig-search pool is configured.
 * - `memory`: no pool, outside production: the in-process engine above.
 * - `unavailable`: no pool in production. The in-process engine would accept a
 *   customer's index and lose it at the next restart, so nothing is stored or
 *   searched until a pool is configured.
 */
export type PoolMode = 'live' | 'memory' | 'unavailable'

export function poolMode(): PoolMode {
  const { url, adminKey } = getPoolRuntime()
  if (url && adminKey)
    return 'live'
  return process.env.APP_ENV === 'production' ? 'unavailable' : 'memory'
}

/** Whether to talk to the live pool. Throws a 503 when there is none and production needs one. */
export function isLivePool(): boolean {
  const mode = poolMode()
  if (mode === 'unavailable')
    throw new HttpError(503, 'Search is not available yet. Your projects and API keys are safe; try again later.')
  return mode === 'live'
}

export type PoolHealth = 'ok' | 'unreachable' | 'not_configured' | 'in_memory'

/** What `/api/health` says about the pool: asks the node itself, briefly. */
export async function poolHealth(timeoutMs = 2000): Promise<PoolHealth> {
  const mode = poolMode()
  if (mode !== 'live')
    return mode === 'memory' ? 'in_memory' : 'not_configured'
  try {
    const res = await fetch(`${getPoolRuntime().url}/health`, { signal: AbortSignal.timeout(timeoutMs) })
    await res.arrayBuffer()
    return res.ok ? 'ok' : 'unreachable'
  }
  catch {
    return 'unreachable'
  }
}
