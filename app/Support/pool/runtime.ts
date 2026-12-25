import { readFileSync } from 'node:fs'
import process from 'node:process'
import { config } from '@stacksjs/config'
import { HttpError } from '@stacksjs/error-handling'
import { log } from '@stacksjs/logging'

export const ENGINE_FETCH_TIMEOUT_MS = 10_000
/** Changing a collection reads all its documents again. */
export const ENGINE_REBUILD_TIMEOUT_MS = 60_000

export interface PoolRuntimeOverride {
  url: string
  adminKey: string
}

let runtimeOverride: PoolRuntimeOverride | null = null

export function configurePoolRuntime(override: PoolRuntimeOverride | null): void {
  runtimeOverride = override
}

let keyFromFile: { path: string, key: string } | null = null

/** The key in `path`, read once until the engine refuses it. A file that is missing or empty is asked for again next time. */
export function readKeyFile(path: string): string {
  if (!path)
    return ''
  if (keyFromFile?.path === path)
    return keyFromFile.key
  try {
    const key = readFileSync(path, 'utf8').trim()
    if (key)
      keyFromFile = { path, key }
    return key
  }
  catch (error) {
    log.error(`[pool] the root key could not be read from ${path}`, error)
    return ''
  }
}

/** Whether the file holds another key than `refused`: `deploy.ts --rotate-key` replaced it since it was read. */
function keyWasReplaced(refused: string): boolean {
  if (!keyFromFile || keyFromFile.key !== refused)
    return false
  const { path } = keyFromFile
  keyFromFile = null
  return ![refused, ''].includes(readKeyFile(path))
}

export function getPoolRuntime(): PoolRuntimeOverride {
  if (runtimeOverride)
    return runtimeOverride
  return {
    url: String(config.searchhq.pool.url || '').replace(/\/+$/, ''),
    adminKey: String(config.searchhq.pool.adminKey || '') || readKeyFile(String(config.searchhq.pool.adminKeyFile || '')),
  }
}

export interface EngineAccess {
  apiKey: string
  /** Act in this namespace with the pool's own admin key. */
  namespace?: string
}

type EngineRequest = RequestInit & EngineAccess

/** A request to the pool. Resolves with a successful response, unread; anything else throws. */
export async function engineResponse(path: string, { apiKey, namespace, ...init }: EngineRequest): Promise<Response> {
  const headers = new Headers(init.headers)
  headers.set('Authorization', `Bearer ${apiKey}`)
  if (namespace)
    headers.set('X-Namespace', namespace)
  if (!headers.has('Content-Type') && init.body !== undefined)
    headers.set('Content-Type', 'application/json')

  let res: Response
  try {
    res = await fetch(`${getPoolRuntime().url}${path}`, { ...init, headers, signal: init.signal ?? AbortSignal.timeout(ENGINE_FETCH_TIMEOUT_MS) })
  }
  catch (error) {
    log.error(`[pool] ${init.method ?? 'GET'} ${path} got no answer`, error)
    throw new HttpError(502, 'The search engine did not answer. Try again shortly.')
  }
  if (res.ok)
    return res
  if (res.status === 401 && keyWasReplaced(apiKey) && !(init.body instanceof ReadableStream)) {
    await res.body?.cancel()
    return await engineResponse(path, { ...init, namespace, apiKey: getPoolRuntime().adminKey })
  }
  const { code, message } = readEngineError(await bodyText(res))
  throw engineError(res.status, message || `The search engine answered ${res.status}.`, code)
}

/** An answer's text. The time limit covers it too, and can end in the middle. */
async function bodyText(res: Response): Promise<string> {
  try {
    return await res.text()
  }
  catch (error) {
    log.error(`[pool] ${new URL(res.url).pathname} stopped in the middle of its answer`, error)
    throw new HttpError(502, 'The search engine did not answer. Try again shortly.')
  }
}

const UNREADABLE = 'The search engine sent an answer that could not be read.'

async function engineJson(path: string, init: EngineRequest): Promise<unknown> {
  const text = await bodyText(await engineResponse(path, init))
  try {
    return text ? JSON.parse(text) : {}
  }
  catch {
    throw new HttpError(502, UNREADABLE)
  }
}

/** A request the pool answers with a JSON object. Its fields are unknown until read. */
export async function engineFetch(path: string, init: EngineRequest): Promise<Record<string, unknown>> {
  const answer = await engineJson(path, init)
  if (!answer || typeof answer !== 'object' || Array.isArray(answer))
    throw new HttpError(502, UNREADABLE)
  return answer as Record<string, unknown>
}

/** A request the pool answers with a JSON list. */
export async function engineList(path: string, init: EngineRequest): Promise<unknown[]> {
  const answer = await engineJson(path, init)
  if (!Array.isArray(answer))
    throw new HttpError(502, UNREADABLE)
  return answer
}

/** A count in an answer. Guessing 0 for a missing one could bill or limit somebody wrongly. */
export function engineCount(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value))
    throw new HttpError(502, UNREADABLE)
  return value
}

/** The native API answers `{ error: { code, message } }`, the Typesense one `{ message }`. */
function readEngineError(text: string): { code: string, message: string } {
  try {
    const body = JSON.parse(text) as { message?: unknown, error?: { code?: unknown, message?: unknown } }
    return { code: String(body.error?.code ?? ''), message: String(body.error?.message ?? body.message ?? '') }
  }
  catch {
    return { code: '', message: '' }
  }
}

/**
 * An engine failure as the API's caller should see it. A 401 or 403 means the
 * control plane's own engine key was refused, never that the caller's session
 * ended, so it is a 502 (a dashboard would otherwise sign the user out) with
 * none of the engine's wording. The exception is a namespace at its plan's
 * limit, which the engine also answers with 403: a 402, since waiting does not
 * help and a bigger plan does, unlike the 429 of a caller going too fast. Engine 5xx are 502 too; other
 * 4xx keep their meaning (404, 409, 422, 429).
 */
export function engineError(status: number, message: string, code = ''): HttpError {
  if (code === 'quota_exceeded')
    return new HttpError(402, 'This project is at its plan\'s limit of collections or documents.')
  if (status === 401 || status === 403)
    return new HttpError(502, 'The search engine refused the request. Try again shortly.')
  if (message === 'UnknownColumn')
    return new HttpError(422, 'Filters, sorting and facets work on columns: one of the names is not a column of this collection.')
  if (status >= 400 && status < 500)
    return new HttpError(status, message)
  return new HttpError(502, message)
}

/**
 * One piece of an engine path. `.` and `..` survive URL encoding and are then
 * resolved away, so a request for the document `..` would reach the collection
 * itself, and deleting it would drop the collection.
 */
export function enginePathPart(value: string, what: string): string {
  if (!value || value === '.' || value === '..')
    throw new HttpError(422, `"${value}" is not a valid ${what}.`)
  return encodeURIComponent(value)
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

export type PoolHealth = 'ok' | 'unreachable' | 'refused' | 'not_configured' | 'in_memory'

/**
 * What `/api/health` says about the pool: asks the node itself, briefly, for
 * something only the root key may read. An engine that answers everybody but
 * this app is no use to it. There may be no such namespace, which it says only
 * to a key it accepts.
 */
export async function poolHealth(timeoutMs = 2000): Promise<PoolHealth> {
  const mode = poolMode()
  if (mode !== 'live')
    return mode === 'memory' ? 'in_memory' : 'not_configured'
  try {
    const { url, adminKey } = getPoolRuntime()
    const res = await fetch(`${url}/v1/namespaces/default`, { headers: { Authorization: `Bearer ${adminKey}` }, signal: AbortSignal.timeout(timeoutMs) })
    await res.arrayBuffer()
    if (res.status === 401 && keyWasReplaced(adminKey))
      return await poolHealth(timeoutMs)
    if (res.status === 401 || res.status === 403)
      return 'refused'
    return res.ok || res.status === 404 ? 'ok' : 'unreachable'
  }
  catch {
    return 'unreachable'
  }
}
