/**
 * Reading the team's audit log. Entries are the framework's `activities`
 * rows with the team's `team_id`; the application only appends them, and no
 * route updates or deletes one.
 */

import { db, sqlDateTime } from '@stacksjs/database'
import { HttpError } from '@stacksjs/error-handling'
import { isoTime } from '../Support/time'

export interface AuditEntry {
  id: number
  action: string
  description: string
  actor: { user_id: number | null, name: string | null, causer: string | null }
  target: { type: string | null, id: number | null }
  properties: Record<string, unknown> | null
  changes: Record<string, { from: unknown, to: unknown }> | null
  ip_address: string | null
  request_id: string | null
  created_at: string
}

export interface AuditFilters {
  actor?: unknown
  action?: unknown
  target?: unknown
  from?: unknown
  to?: unknown
  before?: unknown
  limit?: unknown
}

const ENTRY_COLUMNS = ['id', 'type', 'description', 'causer', 'user_id', 'subject_type', 'subject_id', 'properties', 'changes', 'ip_address', 'request_id', 'created_at'] as const

const ACTION = /^[a-z_]+(?:\.[a-z_]+)?(?:\.\*)?$/
const TARGET = /^([A-Z]\w{0,99})(?::(\d+))?$/

const present = (value: unknown): value is string | number => value !== undefined && value !== null && value !== ''

function parseDate(value: unknown, name: string): Date {
  const date = new Date(String(value))
  if (Number.isNaN(date.getTime()))
    throw new HttpError(422, `${name} must be a date, like 2026-12-01 or 2026-12-01T09:30:00Z.`)
  return date
}

function positiveInt(value: unknown, name: string, max = Number.MAX_SAFE_INTEGER): number {
  const n = Number(value)
  if (!Number.isSafeInteger(n) || n < 1 || n > max)
    throw new HttpError(422, `${name} must be a whole number from 1 to ${max === Number.MAX_SAFE_INTEGER ? 'any' : max}.`)
  return n
}

function json(value: unknown): any {
  if (value === null || value === undefined || value === '')
    return null
  if (typeof value !== 'string')
    return value
  try {
    return JSON.parse(value)
  }
  catch {
    return null
  }
}

/**
 * A page of the team's log, newest first.
 *
 * - `actor`: a user id, or `system` for what no person did: jobs, and what sign-up set up
 * - `action`: `api_key.rotated`, or `api_key.*` for every key action
 * - `target`: `ApiKey` or `ApiKey:42`
 * - `from` / `to`: dates, inclusive
 * - `before`: an entry id, for the next page (`next_before` of the last one)
 * - `limit`: 1 to 100, default 50
 */
export async function listAuditLog(teamId: number, filters: AuditFilters): Promise<{ data: AuditEntry[], next_before: number | null }> {
  return await readPage(teamId, filters, present(filters.limit) ? positiveInt(filters.limit, 'limit', 100) : 50)
}

async function readPage(teamId: number, filters: AuditFilters, limit: number): Promise<{ data: AuditEntry[], next_before: number | null }> {
  let query = db.selectFrom('activities')
    .select([...ENTRY_COLUMNS])
    .where('team_id', '=', teamId)

  if (present(filters.actor)) {
    query = String(filters.actor) === 'system'
      ? query.where('user_id', 'is', null)
      : query.where('user_id', '=', positiveInt(filters.actor, 'actor'))
  }
  if (present(filters.action)) {
    const action = String(filters.action)
    if (!ACTION.test(action))
      throw new HttpError(422, 'action must be like api_key.rotated, or api_key.* for every key action.')
    query = action.endsWith('.*')
      ? query.where('type', 'like', `${action.slice(0, -1)}%`)
      : query.where('type', '=', action)
  }
  if (present(filters.target)) {
    const match = TARGET.exec(String(filters.target))
    if (!match)
      throw new HttpError(422, 'target must be a type, like ApiKey, or a type and id, like ApiKey:42.')
    query = query.where('subject_type', '=', match[1]!)
    if (match[2])
      query = query.where('subject_id', '=', Number(match[2]))
  }
  if (present(filters.from))
    query = query.where('created_at', '>=', sqlDateTime(parseDate(filters.from, 'from')))
  if (present(filters.to)) {
    const to = parseDate(filters.to, 'to')
    // A bare date means the whole of that day.
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(filters.to)))
      to.setUTCHours(23, 59, 59, 999)
    query = query.where('created_at', '<=', sqlDateTime(to))
  }
  if (present(filters.before))
    query = query.where('id', '<', positiveInt(filters.before, 'before'))

  const rows = await query.orderBy('id', 'desc').limit(limit + 1).execute() as Array<Record<string, any>>
  const page = rows.slice(0, limit)
  return {
    data: await toEntries(page),
    next_before: rows.length > limit ? Number(page[page.length - 1]!.id) : null,
  }
}

/** The team's entries after one of them, oldest first, leaving out any younger than `settledMs`. */
export async function auditEntriesAfter(teamId: number, id: number, limit: number, settledMs: number): Promise<AuditEntry[]> {
  return await toEntries(await db.selectFrom('activities')
    .select([...ENTRY_COLUMNS])
    .where('team_id', '=', teamId)
    .where('id', '>', id)
    .where('created_at', '<=', sqlDateTime(new Date(Date.now() - settledMs)))
    .orderBy('id', 'asc')
    .limit(limit)
    .execute() as Array<Record<string, any>>)
}

/**
 * What an entry says. The Project model's own trail says "Project 2 was
 * updated"; its name and what changed say it better.
 */
function describe(row: Record<string, any>, properties: any, changes: any): string {
  const description = String(row.description ?? '')
  if (row.subject_type !== 'Project' || description !== `Project ${row.subject_id} was ${String(row.type).replace('project.', '')}` || !properties?.name)
    return description
  const name = String(properties.name)
  if (row.type === 'project.created')
    return `Created the project ${name}`
  if (changes?.archived_at)
    return `${changes.archived_at.to ? 'Archived' : 'Restored'} the project ${name}`
  if (changes?.name)
    return `Renamed the project ${changes.name.from} to ${changes.name.to}`
  return `Changed the project ${name}`
}

async function toEntries(page: Array<Record<string, any>>): Promise<AuditEntry[]> {
  const userIds = [...new Set(page.map(row => row.user_id).filter(id => id != null).map(Number))]
  const users = userIds.length === 0
    ? []
    : await db.selectFrom('users').select(['id', 'name', 'email']).where('id', 'in', userIds).execute() as Array<{ id: number, name: string | null, email: string | null }>
  const names = new Map(users.map(user => [Number(user.id), String(user.name ?? user.email ?? `User ${user.id}`)]))
  return page.map(row => ({ row, properties: json(row.properties), changes: json(row.changes) })).map(({ row, properties, changes }) => ({
    id: Number(row.id),
    action: String(row.type),
    description: describe(row, properties, changes),
    actor: { user_id: row.user_id == null ? null : Number(row.user_id), name: row.user_id == null ? null : names.get(Number(row.user_id)) ?? null, causer: row.causer ?? null },
    target: { type: row.subject_type || null, id: row.subject_id == null ? null : Number(row.subject_id) },
    properties,
    changes,
    ip_address: row.ip_address ?? null,
    request_id: row.request_id ?? null,
    created_at: isoTime(row.created_at) ?? '',
  }))
}

const CSV_PAGE = 1000
const CSV_HEADER = ['id', 'time', 'action', 'description', 'actor_id', 'actor', 'target_type', 'target_id', 'properties', 'changes', 'ip_address', 'request_id']

function csvCells({ actor, target, ...entry }: AuditEntry): unknown[] {
  const actorName = actor.name ?? (actor.user_id === null ? 'System' : `User #${actor.user_id}`)
  return [entry.id, entry.created_at, entry.action, entry.description, actor.user_id, actorName, target.type, target.id, entry.properties, entry.changes, entry.ip_address, entry.request_id]
}

/** One CSV cell. A spreadsheet runs text that starts like a formula, and names are typed by people. */
function csvCell(value: unknown): string {
  if (value === null || value === undefined)
    return ''
  const text = typeof value === 'object' ? JSON.stringify(value) : String(value)
  const safe = typeof value === 'string' && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
}

const csvLine = (cells: unknown[]): string => `${cells.map(csvCell).join(',')}\r\n`

/** Every entry the filters match as CSV, newest first, read as it is sent. Bad filters throw before it starts. */
export async function auditLogCsv(teamId: number, filters: AuditFilters): Promise<ReadableStream<Uint8Array>> {
  let page: Awaited<ReturnType<typeof readPage>> | null = await readPage(teamId, filters, CSV_PAGE)
  const encoder = new TextEncoder()
  return new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode(csvLine(CSV_HEADER)))
    },
    async pull(controller) {
      if (!page) {
        controller.close()
        return
      }
      const { data, next_before } = page
      if (data.length > 0)
        controller.enqueue(encoder.encode(data.map(entry => csvLine(csvCells(entry))).join('')))
      page = next_before === null ? null : await readPage(teamId, { ...filters, before: next_before }, CSV_PAGE)
      if (!page)
        controller.close()
    },
  })
}

/**
 * Everyone who appears in the team's audit log, past members included, by
 * name: the choices of the audit page's actor filter.
 */
export async function auditActors(teamId: number): Promise<Array<{ id: number, name: string, email: string | null }>> {
  const rows = await db.selectFrom('activities')
    .innerJoin('users', 'users.id', '=', 'activities.user_id')
    .select(['users.id as id', 'users.name as name', 'users.email as email'])
    .where('activities.team_id', '=', teamId)
    .distinct()
    .execute() as Array<{ id: number, name: string | null, email: string | null }>
  return rows
    .map(row => ({ id: Number(row.id), name: String(row.name ?? row.email ?? `User ${row.id}`), email: row.email ?? null }))
    .sort((a, b) => a.name.localeCompare(b.name))
}
