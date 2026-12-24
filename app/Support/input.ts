import type { RequestInstance } from '@stacksjs/types'
import { HttpError } from '@stacksjs/error-handling'

/** What a route puts in the request besides the body. */
const ROUTE_FIELDS = ['project', 'key', 'team', 'team_id', '_token', '_method']

/**
 * Refuses fields a request does not have. Used where leaving one out has a
 * meaning: a misspelled `collection` would make a key for every collection.
 */
export function refuseUnknownFields(request: Pick<RequestInstance, 'all'>, known: readonly string[]): void {
  const unknown = Object.keys(request.all()).filter(field => !known.includes(field) && !ROUTE_FIELDS.includes(field))
  if (unknown.length)
    throw new HttpError(422, `Unknown ${unknown.length === 1 ? 'field' : 'fields'} ${unknown.map(field => `"${field}"`).join(', ')}. This takes ${known.join(', ')}.`)
}

/** Control characters, which Postgres refuses or nobody can see, and characters of no width. */
const HIDDEN = /[\p{Cc}\u200B\u200E\u200F\u2060\uFEFF\u202A-\u202E\u2066-\u2069]/u

/** A name a person gave: text that shows, of at most 100 characters. */
export function givenName(raw: unknown, message: string): string {
  const name = typeof raw === 'string' ? raw.trim() : ''
  if (!name || name.length > 100 || HIDDEN.test(name))
    throw new HttpError(422, message)
  return name
}

/** A whole number from the query or body, or `fallback` when it is not given. */
export function wholeNumber(raw: unknown, field: string, { min, max, fallback }: { min: number, max: number, fallback: number }): number {
  if (raw === undefined || raw === null || raw === '')
    return fallback
  const value = typeof raw === 'number' || (typeof raw === 'string' && /^-?\d+$/.test(raw)) ? Number(raw) : Number.NaN
  if (!Number.isSafeInteger(value) || value < min || value > max)
    throw new HttpError(422, `${field} must be a whole number from ${min} to ${max}.`)
  return value
}
