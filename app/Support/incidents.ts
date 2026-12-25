import { cache } from '@stacksjs/cache'
import { HttpError } from '@stacksjs/error-handling'
import { run } from '../Billing/sql'
import Incident from '../Models/Incident'
import IncidentUpdate from '../Models/IncidentUpdate'

/**
 * What the public status page says went wrong. The check made every minute
 * opens an incident when search keeps failing and ends it when it works again.
 * Operators write the rest with `./buddy incident:open` and `incident:update`.
 */

/** What an incident can be about, as the status page names it. */
export const INCIDENT_SERVICES = {
  all: 'All of SearchHQ',
  database: 'Accounts and dashboard',
  search: 'Search on the shared pool',
} as const
export type IncidentService = keyof typeof INCIDENT_SERVICES

export const INCIDENT_STATUSES = ['investigating', 'identified', 'monitoring', 'resolved'] as const
export type IncidentStatus = typeof INCIDENT_STATUSES[number]

export interface PublicIncident {
  id: string
  title: string
  service: string
  started_at: string
  resolved_at: string | null
  /** The newest first. */
  updates: Array<{ status: string, message: string, at: string }>
}

const DAY_MS = 86_400_000
/** As many in a row as wake an operator (app/Support/watch.ts): a restart takes a minute or two. */
const FAILING_CHECKS = 3

async function post(incidentId: number, status: IncidentStatus, message: string, at: Date): Promise<void> {
  await IncidentUpdate.create({ incident_id: incidentId, status, message, postedAt: at.toISOString() } as never)
  if (status === 'resolved')
    run('UPDATE incidents SET resolved_at = ? WHERE id = ? AND resolved_at IS NULL', [at.toISOString(), incidentId])
}

function written(value: string, what: string, most: number): string {
  const text = value.trim()
  if (!text || text.length > most)
    throw new HttpError(422, `The ${what} must have 1 to ${most} characters.`)
  return text
}

function statusOf(value: string): IncidentStatus {
  if (!(INCIDENT_STATUSES as readonly string[]).includes(value))
    throw new HttpError(422, `The status must be one of: ${INCIDENT_STATUSES.join(', ')}.`)
  return value as IncidentStatus
}

/** Open an incident with its first message. Answers its public id. */
export async function openIncident(input: { title: string, message: string, service?: string, status?: string, startedAt?: Date, automatic?: boolean }, now = new Date()): Promise<string> {
  const { service = 'all', status = 'investigating', startedAt = now, automatic = false } = input
  if (!(service in INCIDENT_SERVICES))
    throw new HttpError(422, `The service must be one of: ${Object.keys(INCIDENT_SERVICES).join(', ')}.`)
  const [title, message, first] = [written(input.title, 'title', 200), written(input.message, 'message', 2000), statusOf(status)]
  const incident = await Incident.create({ title, service, startedAt: startedAt.toISOString(), automatic } as never)
  await post(Number(incident.id), first, message, now)
  return String(incident.uuid)
}

/** Add a message to the incident with this id, or to the only open one. */
export async function updateIncident(input: { id?: string, status: string, message: string }, now = new Date()): Promise<string> {
  const [status, message] = [statusOf(input.status), written(input.message, 'message', 2000)]
  const found = input.id
    ? run('SELECT id, uuid FROM incidents WHERE uuid = ?', [input.id])
    : run('SELECT id, uuid FROM incidents WHERE resolved_at IS NULL')
  if (found.length > 1)
    throw new HttpError(422, `More than one incident is open. Name one: ${found.map(row => String(row.uuid)).join(', ')}.`)
  const [incident] = found
  if (!incident)
    throw new HttpError(404, input.id ? `There is no incident ${input.id}.` : 'No incident is open.')
  await post(Number(incident.id), status, message, now)
  return String(incident.uuid)
}

/** Every incident that is open, and those that began in the last `days`, the newest first. */
export async function publicIncidents(days = 90, now = new Date()): Promise<PublicIncident[]> {
  const incidents = run('SELECT id, uuid, title, service, started_at, resolved_at FROM incidents WHERE resolved_at IS NULL OR started_at >= ? ORDER BY started_at DESC, id DESC', [new Date(now.getTime() - days * DAY_MS).toISOString()])
  if (!incidents.length)
    return []
  const updates = run(`SELECT incident_id, status, message, posted_at FROM incident_updates WHERE incident_id IN (${incidents.map(() => '?').join(', ')}) ORDER BY posted_at DESC, id DESC`, incidents.map(row => row.id))
  return incidents.map(incident => ({
    id: String(incident.uuid),
    title: String(incident.title),
    service: INCIDENT_SERVICES[String(incident.service) as IncidentService] ?? String(incident.service),
    started_at: String(incident.started_at),
    resolved_at: incident.resolved_at ? String(incident.resolved_at) : null,
    updates: updates.filter(row => Number(row.incident_id) === Number(incident.id)).map(row => ({ status: String(row.status), message: String(row.message), at: String(row.posted_at) })),
  }))
}

const minutes = (from: string, until: Date): string => {
  const count = Math.max(1, Math.round((until.getTime() - Date.parse(from)) / 60_000))
  return count === 1 ? '1 minute' : count < 120 ? `${count} minutes` : `${Math.round(count / 60)} hours`
}

/**
 * What the check of search made this minute found. After three failures in a
 * row it opens an incident, unless an operator has one open about it. The
 * first check that passes ends the one it opened, and never one of an operator's.
 */
export async function recordSearchOutage(works: boolean, now = new Date()): Promise<void> {
  const key = 'incident:search:failed'
  const open = run('SELECT id, started_at, automatic FROM incidents WHERE resolved_at IS NULL AND service IN (?, ?)', ['search', 'all'])
  if (works) {
    await cache.forget(key)
    for (const incident of open.filter(row => row.automatic === true || Number(row.automatic) === 1))
      await post(Number(incident.id), 'resolved', `Search answers again. It was down for about ${minutes(String(incident.started_at), now)}.`, now)
    return
  }
  const failed = Number(await cache.get<number>(key) ?? 0) + 1
  await cache.set(key, failed, 3600)
  if (failed < FAILING_CHECKS || open.length)
    return
  await openIncident({
    title: 'Search is not answering',
    service: 'search',
    message: 'Searches and changes to documents on the shared pool fail. Our checks noticed this and have alerted us.',
    startedAt: new Date(now.getTime() - (FAILING_CHECKS - 1) * 60_000),
    automatic: true,
  }, now)
}

const xml = (text: string): string => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')

/** The incidents as RSS 2.0, one item for each message, so a reader shows every step. */
export function incidentFeed(incidents: PublicIncident[], site: string): string {
  const items = incidents
    .flatMap(incident => incident.updates.map((update, index) => ({ incident, update, guid: `${incident.id}#${incident.updates.length - index}` })))
    .sort((a, b) => b.update.at.localeCompare(a.update.at))
    .map(({ incident, update, guid }) => `<item><title>${xml(`${incident.title}: ${update.status}`)}</title><link>${xml(site)}/status</link><guid isPermaLink="false">${xml(guid)}</guid><pubDate>${new Date(update.at).toUTCString()}</pubDate><description>${xml(`${incident.service}. ${update.message}`)}</description></item>`)
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>SearchHQ status</title><link>${xml(site)}/status</link><description>Incidents at SearchHQ, as they happen.</description><language>en</language><atom:link href="${xml(site)}/status.xml" rel="self" type="application/rss+xml"/>${items.join('')}</channel></rss>
`
}
