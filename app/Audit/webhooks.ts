/**
 * Sends what happens in a team to the addresses it chose: its audit entries,
 * the limits it nears and the invoices that close, as each address asks. The framework signs them, refuses private addresses, retries, and
 * switches an address off that keeps failing (`@stacksjs/notifications/webhooks`). What is here says whose they are and
 * which entries are still to be sent.
 */

import type { WebhookEndpoint } from '@stacksjs/notifications/webhooks'
import type { WebhookEvent } from '../../resources/data/webhookEvents'
import { cache } from '@stacksjs/cache'
import { db } from '@stacksjs/database'
import { HttpError } from '@stacksjs/error-handling'
import { log } from '@stacksjs/logging'
import {
  createWebhookEndpoint,
  deleteWebhookEndpoint,
  dispatchWebhook,
  enableWebhookEndpoint,
  findWebhookEndpoint,
  redeliverWebhook,
  rotateWebhookSecret,
  sendTestWebhook,
  updateWebhookEndpoint,
  WEBHOOK_TEST_EVENT,
  webhookDeliveries,
  webhookEndpoints,
  WebhookError,
} from '@stacksjs/notifications/webhooks'
import { logActivity } from '@stacksjs/orm'
import { job } from '@stacksjs/queue'
import { WEBHOOK_EVENTS } from '../../resources/data/webhookEvents'
import { run } from '../Billing/sql'
import { auditEntriesAfter } from './log'

const ENTRY: WebhookEvent = 'audit.entry'
const MOST_ENDPOINTS = 3
const RECENT_DELIVERIES = 5
const BATCH = 200
/** Two requests can finish in another order than their entries' ids, so the newest wait a moment. */
const SETTLED_MS = 5000

const ownerOf = (teamId: number) => ({ type: 'Team', id: teamId })

async function showEndpoint(endpoint: WebhookEndpoint) {
  const deliveries = await webhookDeliveries(endpoint.id, RECENT_DELIVERIES)
  return {
    id: endpoint.id,
    url: endpoint.url,
    events: endpoint.events,
    status: endpoint.status,
    disabled_reason: endpoint.disabledReason,
    created_at: new Date(endpoint.createdAt).toISOString(),
    // Never the answer's text: it is the receiver's, and may hold anything.
    deliveries: deliveries.map(delivery => ({
      id: delivery.id,
      event: delivery.event,
      status: delivery.status,
      status_code: delivery.statusCode,
      attempt: delivery.attempt,
      at: new Date(delivery.completedAt ?? delivery.scheduledAt).toISOString(),
    })),
  }
}

export async function teamWebhooks(teamId: number) {
  return await Promise.all((await webhookEndpoints(ownerOf(teamId))).map(showEndpoint))
}

async function teamEndpoint(teamId: number, id: string): Promise<WebhookEndpoint> {
  const endpoint = await findWebhookEndpoint(id)
  if (!endpoint || endpoint.ownerType !== 'Team' || endpoint.ownerId !== String(teamId))
    throw new HttpError(404, 'This team has no such webhook.')
  return endpoint
}

async function audited(teamId: number, change: string, description: string, endpoint: WebhookEndpoint): Promise<void> {
  // The host only: a path or query often holds the receiver's own secret.
  await logActivity({ type: `team.webhook_${change}`, description, subject: { type: 'Webhook', id: null }, teamId, properties: { name: new URL(endpoint.url).host, webhook: endpoint.id } })
}

const latestEntry = async (teamId: number): Promise<number> => {
  const row = await db.selectFrom('activities').select(['id']).where('team_id', '=', teamId).orderBy('id', 'desc').limit(1).executeTakeFirst() as { id: number } | undefined
  return Number(row?.id ?? 0)
}

/** The events somebody chose; audit entries when they said nothing. */
export function chosenEvents(value: unknown): WebhookEvent[] {
  if (value === undefined || value === null)
    return [ENTRY]
  if (!Array.isArray(value) || value.length === 0 || value.some(event => !WEBHOOK_EVENTS.includes(event)))
    throw new HttpError(422, `events must list at least one of: ${WEBHOOK_EVENTS.join(', ')}.`)
  return WEBHOOK_EVENTS.filter(event => value.includes(event))
}

/**
 * The first address for audit entries starts from now, not from the start of
 * the log. Call it before that address has them, because the job that sends
 * entries may run in between.
 */
async function startEntriesNow(teamId: number, known: WebhookEndpoint[], events: WebhookEvent[]): Promise<void> {
  if (events.includes(ENTRY) && !known.some(endpoint => endpoint.events.includes(ENTRY)))
    await db.updateTable('teams').set({ audit_sent_id: await latestEntry(teamId) } as never).where('id', '=', teamId).execute()
}

/** Add an address. Its secret is in the answer and never shown again. */
export async function addTeamWebhook(teamId: number, url: string, events: WebhookEvent[]) {
  const known = await webhookEndpoints(ownerOf(teamId))
  if (known.length >= MOST_ENDPOINTS)
    throw new HttpError(422, `A team can have ${MOST_ENDPOINTS} webhooks. Delete one first.`)
  if (known.some(endpoint => endpoint.url === url))
    throw new HttpError(409, 'The team already sends to this address.')
  await startEntriesNow(teamId, known, events)
  let created: Awaited<ReturnType<typeof createWebhookEndpoint>>
  try {
    created = await createWebhookEndpoint(ownerOf(teamId), { url, events })
  }
  catch (error) {
    if (error instanceof WebhookError)
      throw new HttpError(422, error.message)
    throw error
  }
  // Checked again: requests made at once all saw room for one more.
  if ((await webhookEndpoints(ownerOf(teamId))).length > MOST_ENDPOINTS) {
    await deleteWebhookEndpoint(created.endpoint.id)
    throw new HttpError(422, `A team can have ${MOST_ENDPOINTS} webhooks. Delete one first.`)
  }
  await audited(teamId, 'added', 'Added a webhook', created.endpoint)
  return { ...await showEndpoint(created.endpoint), secret: created.secret }
}

export async function removeTeamWebhook(teamId: number, id: string): Promise<void> {
  const endpoint = await teamEndpoint(teamId, id)
  await deleteWebhookEndpoint(endpoint.id)
  await audited(teamId, 'removed', 'Deleted a webhook', endpoint)
}

/** Choose anew what an address gets. */
export async function changeWebhookEvents(teamId: number, id: string, events: WebhookEvent[]) {
  const endpoint = await teamEndpoint(teamId, id)
  await startEntriesNow(teamId, await webhookEndpoints(ownerOf(teamId)), events)
  const changed = await updateWebhookEndpoint(endpoint.id, { events })
  await audited(teamId, 'events_changed', `Chose what a webhook gets: ${events.join(', ')}`, endpoint)
  return await showEndpoint(changed)
}

/**
 * Post an event to the team's addresses that ask for it, once for each `key`.
 * Never throws: what it tells of has happened, and goes on without it.
 */
export async function sendTeamEvent(teamId: number, event: Exclude<WebhookEvent, 'audit.entry'>, payload: Record<string, unknown>, key: string): Promise<void> {
  try {
    await dispatchWebhook(ownerOf(teamId), event, payload, { idempotencyKey: `${event}:${key}` })
  }
  catch (error) {
    log.error(`[webhooks] ${event} of team ${teamId} could not be sent: ${error instanceof Error ? error.message : String(error)}`)
  }
}

/** A new secret. The old one signs as well for a day, so the receiver can change over. */
export async function rotateTeamWebhook(teamId: number, id: string): Promise<{ secret: string }> {
  const endpoint = await teamEndpoint(teamId, id)
  const { secret } = await rotateWebhookSecret(endpoint.id)
  await audited(teamId, 'secret_rotated', 'Rotated a webhook\'s signing secret', endpoint)
  return { secret }
}

/**
 * Send again to an address that was switched off, starting with what it never
 * got: an event whose tries ran out, or ended when the address was switched
 * off, is not sent by itself any more.
 */
export async function resumeTeamWebhook(teamId: number, id: string): Promise<void> {
  const endpoint = await teamEndpoint(teamId, id)
  await enableWebhookEndpoint(endpoint.id)
  for (const id of lostDeliveries(endpoint.id))
    await redeliverWebhook(id)
  await audited(teamId, 'resumed', 'Switched a webhook back on', endpoint)
}

/** The last try of each event that never arrived and has no try to come, the oldest first. */
function lostDeliveries(endpointId: string): string[] {
  const rows = run(
    `SELECT id, message_id FROM outbound_webhook_deliveries AS tried
     WHERE endpoint_id = ? AND event <> ? AND status = 'failed' AND NOT EXISTS (
       SELECT 1 FROM outbound_webhook_deliveries AS other
       WHERE other.endpoint_id = tried.endpoint_id AND other.message_id = tried.message_id AND other.status <> 'failed'
     ) ORDER BY created_at, attempt`,
    [endpointId, WEBHOOK_TEST_EVENT],
  )
  return [...new Map(rows.map(row => [String(row.message_id), String(row.id)])).values()]
}

export async function testTeamWebhook(teamId: number, id: string): Promise<void> {
  await sendTestWebhook((await teamEndpoint(teamId, id)).id)
}

/**
 * Queue every entry not sent yet, oldest first. While all of a team's
 * addresses are switched off its entries wait, and go out once one is back.
 * One team's trouble stays its own: the others are still served.
 */
export async function dispatchAuditWebhooks(): Promise<{ entries: number, failed: number }> {
  let entries = 0
  let failed = 0
  const owners = await db.selectFrom('outbound_webhook_endpoints').select(['owner_id'])
    .where('owner_type', '=', 'Team').where('status', '=', 'active').distinct().execute() as Array<{ owner_id: string }>
  for (const teamId of owners.map(row => Number(row.owner_id))) {
    try {
      entries += await dispatchTeamEntries(teamId)
    }
    catch (error) {
      failed++
      log.error(`[audit] the webhooks of team ${teamId} could not be served: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  return { entries, failed }
}

async function dispatchTeamEntries(teamId: number): Promise<number> {
  // An address that is on but asks for other things must not use up the entries one that is off waits for.
  if (!(await webhookEndpoints(ownerOf(teamId))).some(endpoint => endpoint.status === 'active' && endpoint.events.includes(ENTRY)))
    return 0
  const team = await db.selectFrom('teams').select(['audit_sent_id']).where('id', '=', teamId).executeTakeFirst() as { audit_sent_id: number | null } | undefined
  if (!team)
    return 0
  let entries = 0
  let sent = Number(team.audit_sent_id ?? 0)
  let batch: Awaited<ReturnType<typeof auditEntriesAfter>>
  do {
    batch = await auditEntriesAfter(teamId, sent, BATCH, SETTLED_MS)
    try {
      for (const entry of batch) {
        try {
          // The key makes a second run after a crash skip what the first one queued.
          await dispatchWebhook(ownerOf(teamId), ENTRY, entry, { idempotencyKey: `audit:${entry.id}` })
          entries++
        }
        catch (error) {
          // Refused for what it is, such as its size: it would be refused every time.
          if (!(error instanceof WebhookError))
            throw error
          log.error(`[audit] entry ${entry.id} of team ${teamId} cannot be sent: ${error.message}`)
        }
        sent = entry.id
      }
    }
    finally {
      if (batch.length > 0)
        await db.updateTable('teams').set({ audit_sent_id: sent } as never).where('id', '=', teamId).execute()
    }
  } while (batch.length === BATCH)
  return entries
}

/**
 * Tell a team, once, about an address that was switched off because it kept
 * failing. Its own people switching one off is in the audit log instead.
 */
export async function announceDisabledWebhooks(): Promise<number> {
  const rows = await db.selectFrom('outbound_webhook_endpoints').selectAll()
    .where('owner_type', '=', 'Team').where('status', '=', 'disabled').where('failure_count', '>', 0).execute() as Array<{ id: string, owner_id: string, url: string, disabled_at: number | string | null }>
  let told = 0
  for (const row of rows) {
    const key = `webhook-off:${row.id}:${row.disabled_at}`
    if (!await cache.add(key, 1, 90 * 86_400))
      continue
    try {
      await job('SendWebhookNotice', { teamId: Number(row.owner_id), host: new URL(row.url).host }).dispatch()
      told++
    }
    catch (error) {
      await cache.forget(key)
      throw error
    }
  }
  return told
}
