import type { PoolTierId } from '../Support/zigSearchPool'
import { config } from '@stacksjs/config'
import { db, getDatabaseDialect } from '@stacksjs/database'
import { HttpError } from '@stacksjs/error-handling'
import { log } from '@stacksjs/logging'
import BillingPeriod from '../Models/BillingPeriod'
import Cluster from '../Models/Cluster'
import ClusterUsageSegment from '../Models/ClusterUsageSegment'
import Project from '../Models/Project'
import TeamBilling from '../Models/TeamBilling'
import { auditBilling } from '../Support/audit'
import { sendOpsAlert } from '../Support/opsAlerts'
import { provisionProjectNamespace } from '../Support/zigSearchPool'
import { run, sql, sqlNow } from './sql'

export interface InvoiceLineItem {
  /** Unique within the invoice; `code` says what was billed and can repeat. */
  id: string
  code: string
  description: string
  quantity: number
  unit: string
  unitCents: number
  amountCents: number
}

export interface InvoicePreview {
  id: string
  status: 'upcoming' | 'closed'
  periodStart: string
  periodEnd: string
  currency: 'usd'
  planTier: PoolTierId
  lineItems: InvoiceLineItem[]
  subtotalCents: number
  totalCents: number
  spendCapCents: number | null
  capReached: boolean
  capPercent: number | null
}

const HOUR_MS = 3_600_000

function currentPeriodBounds(now = new Date()): { periodStart: string, periodEnd: string } {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0))
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59))
  return { periodStart: start.toISOString(), periodEnd: end.toISOString() }
}

function toMs(value: unknown, fallback: number): number {
  if (value === null || value === undefined || value === '')
    return fallback
  const ms = new Date(String(value)).getTime()
  return Number.isFinite(ms) ? ms : fallback
}

export function getTierSpec(tier: string) {
  const tiers = config.searchhq.pool.tiers
  const key = (tier in tiers ? tier : 'free') as PoolTierId
  return tiers[key]
}

/**
 * The team's billing row for the current period. A first access inserts it
 * (`ON CONFLICT DO NOTHING`, so two at once both get the one row) and an
 * expired period is closed into `billing_periods` before the counters reset.
 */
export async function ensureTeamBilling(teamId: number, now = new Date()) {
  let row = await TeamBilling.where('team_id', teamId).first()
  if (!row) {
    const { periodStart, periodEnd } = currentPeriodBounds(now)
    const stamp = sqlNow(now)
    await db.insertOrIgnore('team_billings', {
      team_id: teamId,
      uuid: crypto.randomUUID(),
      plan_tier: 'free',
      monthly_searches: 0,
      dedicated_hours: 0,
      overage_cents: 0,
      period_start: periodStart,
      period_end: periodEnd,
      created_at: stamp,
      updated_at: stamp,
    } as any)
    row = await TeamBilling.where('team_id', teamId).first()
    if (!row)
      throw new HttpError(500, 'Could not create the team billing record.')
  }

  if (now.getTime() > toMs(row.periodEnd, Number.POSITIVE_INFINITY)) {
    await closeBillingPeriod(row, now)
    return (await TeamBilling.find(row.id))!
  }
  return row
}

/**
 * Store the period that just ended and reset the counters, once: the row is
 * re-read under a lock and only the caller that still sees the old period
 * writes, so two requests at the turn of the month cannot both roll it over
 * or lose the searches made between the read and the reset.
 */
async function closeBillingPeriod(row: any, now: Date): Promise<void> {
  const teamId = Number(row.team_id)
  const oldStart = String(row.periodStart)
  const oldEnd = String(row.periodEnd)
  const endMs = toMs(oldEnd, now.getTime())
  const dedicated = await dedicatedLineItems(teamId, toMs(oldStart, endMs), endMs)
  const { periodStart, periodEnd } = currentPeriodBounds(now)
  const postgres = getDatabaseDialect() === 'postgres'

  await db.transaction((tx: any) => {
    const q = (text: string, params: unknown[]) => tx.unsafe(sql(text), params).execute() as Array<Record<string, unknown>>
    const [current] = q(`SELECT plan_tier, monthly_searches, period_end FROM team_billings WHERE id = ?${postgres ? ' FOR UPDATE' : ''}`, [row.id])
    if (!current || String(current.period_end) !== oldEnd)
      return

    const tier = getTierSpec(String(current.plan_tier ?? 'free'))
    const searches = Number(current.monthly_searches ?? 0)
    const lineItems = [...poolLineItems(tier, searches), ...dedicated]
    const overageCents = computeOverageCents(tier.id as PoolTierId, searches)
    const dedicatedCents = dedicated.reduce((sum, item) => sum + item.amountCents, 0)
    const totalCents = lineItems.reduce((sum, item) => sum + item.amountCents, 0)
    const stamp = sqlNow(now)

    q(`INSERT INTO billing_periods (team_id, period_start, period_end, plan_tier, searches, overage_cents, dedicated_cents, total_cents, line_items, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (team_id, period_start) DO NOTHING`, [teamId, oldStart, oldEnd, tier.id, searches, overageCents, dedicatedCents, totalCents, JSON.stringify(lineItems), stamp, stamp])
    q(`UPDATE team_billings SET monthly_searches = 0, dedicated_hours = 0, overage_cents = 0, cap_alert_sent_at = NULL, period_start = ?, period_end = ?, updated_at = ? WHERE id = ?`, [periodStart, periodEnd, stamp, row.id])
  }, postgres ? {} : { sqliteMode: 'immediate' } as any)
}

export function computeOverageCents(planTier: PoolTierId, monthlySearches: number): number {
  const spec = getTierSpec(planTier)
  if (!spec.allowOverage || spec.overageCentsPer100k <= 0)
    return 0
  const excess = Math.max(0, monthlySearches - spec.includedSearches)
  if (excess === 0)
    return 0
  return Math.ceil(excess / 100_000) * spec.overageCentsPer100k
}

function poolLineItems(tier: ReturnType<typeof getTierSpec>, searches: number): InvoiceLineItem[] {
  const lineItems: InvoiceLineItem[] = [
    {
      id: `pool.${tier.id}`,
      code: `pool.${tier.id}`,
      description: `${tier.name} shared pool (${tier.includedSearches.toLocaleString()} searches included)`,
      quantity: 1,
      unit: 'month',
      unitCents: tier.monthlyCents,
      amountCents: tier.monthlyCents,
    },
  ]
  const overageCents = computeOverageCents(tier.id as PoolTierId, searches)
  if (overageCents > 0) {
    lineItems.push({
      id: 'pool.overage',
      code: 'pool.overage',
      description: 'Shared pool search overage',
      quantity: Math.ceil(Math.max(0, searches - tier.includedSearches) / 100_000),
      unit: '100k searches',
      unitCents: tier.overageCentsPer100k,
      amountCents: overageCents,
    })
  }
  return lineItems
}

// ---------------------------------------------------------------------------
// Dedicated clusters: a usage ledger per cluster
// ---------------------------------------------------------------------------

function clusterRate(cluster: any): { nodes: number, rateCents: number } {
  const nodes = 1 + Number(cluster.replicas ?? 0)
  return { nodes, rateCents: Number(cluster.hourlyCents ?? 0) * nodes }
}

/** Start billing a cluster at its current size: call once it is running. */
export async function openClusterSegment(cluster: any, at = new Date()) {
  const open = await ClusterUsageSegment.where('cluster_id', Number(cluster.id)).whereNull('ended_at').first()
  if (open)
    return open
  const { nodes, rateCents } = clusterRate(cluster)
  return await ClusterUsageSegment.create({
    cluster_id: Number(cluster.id),
    team_id: Number(cluster.team_id),
    size: String(cluster.size),
    nodes,
    rateCents,
    startedAt: at.toISOString(),
  })
}

/** Stop billing a cluster. A no-op for one that never started. */
export async function closeClusterSegment(clusterId: number, at = new Date()): Promise<void> {
  const open = await ClusterUsageSegment.where('cluster_id', clusterId).whereNull('ended_at').get()
  for (const segment of open)
    await segment.update({ endedAt: at.toISOString() })
}

/** After a resize: bill the hours from now at the new price, if it is running. */
export async function repriceClusterSegment(cluster: any, at = new Date()): Promise<void> {
  const open = await ClusterUsageSegment.where('cluster_id', Number(cluster.id)).whereNull('ended_at').first()
  if (!open)
    return
  const { nodes, rateCents } = clusterRate(cluster)
  if (Number(open.rateCents) === rateCents && Number(open.nodes) === nodes && String(open.size) === String(cluster.size))
    return
  await closeClusterSegment(Number(cluster.id), at)
  await openClusterSegment(cluster, at)
}

/** Hours of a segment inside [fromMs, toMs], a started hour counting as a whole one. */
function segmentHours(segment: any, fromMs: number, untilMs: number): number {
  const startMs = Math.max(toMs(segment.startedAt, untilMs), fromMs)
  const endMs = Math.min(toMs(segment.endedAt, untilMs), untilMs)
  if (endMs <= startMs)
    return 0
  return Math.ceil((endMs - startMs) / HOUR_MS)
}

async function dedicatedLineItems(teamId: number, fromMs: number, untilMs: number): Promise<InvoiceLineItem[]> {
  const segments = await ClusterUsageSegment.where('team_id', teamId).get()
  if (!segments.length)
    return []
  const clusters = new Map<number, any>()
  for (const cluster of await Cluster.where('team_id', teamId).get())
    clusters.set(Number(cluster.id), cluster)

  const items: InvoiceLineItem[] = []
  for (const segment of segments) {
    const hours = segmentHours(segment, fromMs, untilMs)
    if (hours === 0)
      continue
    const cluster = clusters.get(Number(segment.cluster_id))
    const nodes = Number(segment.nodes)
    const rate = Number(segment.rateCents)
    items.push({
      // One line per segment: a resized cluster has several in a period, all
      // under its own code.
      id: `segment.${segment.id}`,
      code: `cluster.${cluster?.slug ?? segment.cluster_id}`,
      description: `Dedicated cluster "${cluster?.name ?? 'deleted'}" (${segment.size} × ${nodes} node${nodes === 1 ? '' : 's'}${cluster?.region ? `, ${cluster.region}` : ''})`,
      quantity: hours,
      unit: 'hour',
      unitCents: rate,
      amountCents: hours * rate,
    })
  }
  return items
}

function periodWindow(billing: any): { fromMs: number, untilMs: number } {
  const now = Date.now()
  const periodEndMs = toMs(billing.periodEnd, now)
  return { fromMs: toMs(billing.periodStart, now), untilMs: Math.min(now, periodEndMs) }
}

/** Dedicated cluster charges so far this period, in cents. */
export async function dedicatedCentsSoFar(teamId: number, billing: any): Promise<number> {
  const { fromMs, untilMs } = periodWindow(billing)
  return (await dedicatedLineItems(teamId, fromMs, untilMs)).reduce((sum, item) => sum + item.amountCents, 0)
}

/** Dedicated cluster hours so far this period, every cluster together. */
export async function dedicatedHoursSoFar(teamId: number, billing: any): Promise<number> {
  const { fromMs, untilMs } = periodWindow(billing)
  return (await dedicatedLineItems(teamId, fromMs, untilMs)).reduce((sum, item) => sum + item.quantity, 0)
}

function spendCapOf(billing: any): number | null {
  return billing.spendCapCents === null || billing.spendCapCents === undefined ? null : Number(billing.spendCapCents)
}

export async function calculateInvoicePreview(billing: any, teamId: number): Promise<InvoicePreview> {
  const tier = getTierSpec(String(billing.planTier ?? 'free'))
  const { fromMs, untilMs } = periodWindow(billing)
  const lineItems = [
    ...poolLineItems(tier, Number(billing.monthlySearches ?? 0)),
    ...await dedicatedLineItems(teamId, fromMs, untilMs),
  ]

  const subtotalCents = lineItems.reduce((sum, item) => sum + item.amountCents, 0)
  const spendCapCents = spendCapOf(billing)
  const capReached = spendCapCents !== null && subtotalCents >= spendCapCents
  const capPercent = spendCapCents !== null && spendCapCents > 0
    ? Math.min(100, Math.round((subtotalCents / spendCapCents) * 100))
    : null

  return {
    id: `inv_upcoming_${teamId}_${String(billing.periodStart).slice(0, 7)}`,
    status: 'upcoming',
    periodStart: String(billing.periodStart),
    periodEnd: String(billing.periodEnd),
    currency: 'usd',
    planTier: tier.id as PoolTierId,
    lineItems,
    subtotalCents,
    totalCents: subtotalCents,
    spendCapCents,
    capReached,
    capPercent,
  }
}

/** Closed periods, newest first, shaped like the upcoming invoice. */
export async function listClosedInvoices(teamId: number, limit = 24): Promise<InvoicePreview[]> {
  const periods = await BillingPeriod.where('team_id', teamId).orderByDesc('period_start').limit(limit).get()
  return periods.map((period: any) => {
    let lineItems: InvoiceLineItem[] = []
    try {
      lineItems = JSON.parse(String(period.lineItems ?? '[]'))
    }
    catch {}
    const totalCents = Number(period.totalCents ?? 0)
    return {
      id: `inv_${teamId}_${String(period.periodStart).slice(0, 7)}`,
      status: 'closed' as const,
      periodStart: String(period.periodStart),
      periodEnd: String(period.periodEnd),
      currency: 'usd' as const,
      planTier: getTierSpec(String(period.planTier)).id as PoolTierId,
      lineItems,
      subtotalCents: totalCents,
      totalCents,
      spendCapCents: null,
      capReached: false,
      capPercent: null,
    }
  })
}

// ---------------------------------------------------------------------------
// Search metering
// ---------------------------------------------------------------------------

/**
 * The most searches the period can reach: the free tier's included searches,
 * or what the spend cap leaves room for after the plan fee and the dedicated
 * charges so far. Null when nothing limits it.
 */
function searchLimit(tier: ReturnType<typeof getTierSpec>, spendCapCents: number | null, dedicatedCents: number): { limit: number | null, by: 'free' | 'cap' | null } {
  const freeLimit = tier.allowOverage ? null : tier.includedSearches
  let capLimit: number | null = null
  if (spendCapCents !== null) {
    const budget = spendCapCents - tier.monthlyCents - dedicatedCents
    if (budget < 0)
      capLimit = -1
    else if (tier.allowOverage && tier.overageCentsPer100k > 0)
      capLimit = tier.includedSearches + Math.floor(budget / tier.overageCentsPer100k) * 100_000
  }
  if (freeLimit === null && capLimit === null)
    return { limit: null, by: null }
  if (capLimit === null || (freeLimit !== null && freeLimit <= capLimit))
    return { limit: freeLimit, by: 'free' }
  return { limit: capLimit, by: 'cap' }
}

function freeLimitReason(tier: ReturnType<typeof getTierSpec>): string {
  return `Free tier monthly search limit (${tier.includedSearches.toLocaleString()}) reached.`
}

const CAP_REASON = 'Monthly spend cap reached. Raise your spend cap in Billing to continue.'

/** Keep `overage_cents` in step with the searches, never lowering it. */
function syncOverage(billingId: unknown, tierId: PoolTierId, searches: number): number {
  const overageCents = computeOverageCents(tierId, searches)
  run('UPDATE team_billings SET overage_cents = ? WHERE id = ? AND overage_cents < ?', [overageCents, billingId, overageCents])
  return overageCents
}

/**
 * Tell ops a team reached its spend cap, once a period. The claim is one
 * conditional UPDATE so concurrent searches send one alert, and it is given
 * back when the alert could not be delivered, so the next search retries it.
 */
async function alertSpendCap(billing: any, teamId: number, tier: ReturnType<typeof getTierSpec>, dedicatedCents: number, searches: number): Promise<void> {
  const claimed = run('UPDATE team_billings SET cap_alert_sent_at = ? WHERE id = ? AND cap_alert_sent_at IS NULL RETURNING id', [new Date().toISOString(), billing.id])
  if (!claimed.length)
    return
  const spendCapCents = Number(spendCapOf(billing))
  const projectedTotal = tier.monthlyCents + computeOverageCents(tier.id as PoolTierId, searches) + dedicatedCents
  let delivered = false
  try {
    const alert = await sendOpsAlert({
      severity: 'warning',
      category: 'billing',
      teamId,
      subject: `Spend cap reached for team ${teamId}`,
      message: `Projected usage ($${(projectedTotal / 100).toFixed(2)}) exceeds configured spend cap ($${(spendCapCents / 100).toFixed(2)}).`,
      details: { teamId, currentTotal: projectedTotal, spendCapCents, planTier: tier.id, dedicatedCents },
    })
    delivered = alert.delivered
  }
  finally {
    if (!delivered)
      run('UPDATE team_billings SET cap_alert_sent_at = NULL WHERE id = ?', [billing.id])
  }
}

/**
 * Count searches against the team's period before they run. One conditional
 * UPDATE adds them only while the result stays inside the free tier's limit and
 * the spend cap, so concurrent searches can neither lose increments nor slip
 * past a limit together. A refused call adds nothing.
 */
export async function recordSearchUsage(teamId: number, count = 1): Promise<{ allowed: boolean, reason?: string }> {
  if (!Number.isSafeInteger(count) || count < 1)
    throw new HttpError(422, 'Search usage increment must be a positive whole number.')

  const billing = await ensureTeamBilling(teamId)
  const tier = getTierSpec(String(billing.planTier ?? 'free'))
  const dedicatedCents = await dedicatedCentsSoFar(teamId, billing)
  const { limit, by } = searchLimit(tier, spendCapOf(billing), dedicatedCents)

  const rows = limit === null
    ? run('UPDATE team_billings SET monthly_searches = monthly_searches + ?, updated_at = ? WHERE id = ? RETURNING monthly_searches', [count, sqlNow(), billing.id])
    : run('UPDATE team_billings SET monthly_searches = monthly_searches + ?, updated_at = ? WHERE id = ? AND monthly_searches + ? <= ? RETURNING monthly_searches', [count, sqlNow(), billing.id, count, limit])

  if (!rows.length) {
    if (by === 'cap') {
      await alertSpendCap(billing, teamId, tier, dedicatedCents, Number(billing.monthlySearches ?? 0) + count)
      return { allowed: false, reason: CAP_REASON }
    }
    return { allowed: false, reason: freeLimitReason(tier) }
  }

  syncOverage(billing.id, tier.id as PoolTierId, Number(rows[0]?.monthly_searches ?? 0))
  return { allowed: true }
}

/** Give back searches counted by `recordSearchUsage` for a search that failed. */
export async function releaseSearchUsage(teamId: number, count = 1): Promise<void> {
  if (!Number.isSafeInteger(count) || count < 1)
    return
  run('UPDATE team_billings SET monthly_searches = CASE WHEN monthly_searches >= ? THEN monthly_searches - ? ELSE 0 END, updated_at = ? WHERE team_id = ?', [count, count, sqlNow(), teamId])
}

/**
 * Bill searches the engine already served (API traffic, read by the usage
 * sync). They cannot be refused after the fact, so they are always added, and
 * a team that has gone past its free limit or spend cap is reported to ops.
 */
export async function recordServedSearches(teamId: number, count: number): Promise<{ overLimit: boolean }> {
  if (!Number.isSafeInteger(count) || count < 1)
    return { overLimit: false }
  const billing = await ensureTeamBilling(teamId)
  const tier = getTierSpec(String(billing.planTier ?? 'free'))
  const [row] = run('UPDATE team_billings SET monthly_searches = monthly_searches + ?, updated_at = ? WHERE id = ? RETURNING monthly_searches', [count, sqlNow(), billing.id])
  const searches = Number(row?.monthly_searches ?? Number(billing.monthlySearches ?? 0) + count)
  syncOverage(billing.id, tier.id as PoolTierId, searches)

  const dedicatedCents = await dedicatedCentsSoFar(teamId, billing)
  const { limit, by } = searchLimit(tier, spendCapOf(billing), dedicatedCents)
  if (limit === null || searches <= limit)
    return { overLimit: false }
  if (by === 'cap')
    await alertSpendCap(billing, teamId, tier, dedicatedCents, searches)
  else
    log.warn(`[billing] team ${teamId} served ${searches} searches, over the ${tier.name} limit of ${tier.includedSearches}`)
  return { overLimit: true }
}

// ---------------------------------------------------------------------------
// Plan and spend cap changes
// ---------------------------------------------------------------------------

/**
 * Move a team to another tier. Every active project's namespace gets the new
 * quotas first; if one fails, the ones already changed go back to the old
 * tier and the plan is left as it was. Paid tiers are only reached through
 * checkout (UpdatePlanAction refuses them); this is also what that will call.
 */
export async function changeTeamPlan(teamId: number, tierId: string) {
  const tiers = config.searchhq.pool.tiers
  if (!(tierId in tiers))
    throw new HttpError(422, `Unknown plan tier "${tierId}". Choose one of: ${Object.keys(tiers).join(', ')}.`)

  const billing = await ensureTeamBilling(teamId)
  const prevTier = String(billing.planTier ?? 'free') as PoolTierId
  const nextTier = tierId as PoolTierId

  const projects = (await Project.where('team_id', teamId).get()).filter((p: any) => !p.archivedAt)
  const synced: any[] = []
  try {
    for (const project of projects) {
      await provisionProjectNamespace(project, nextTier)
      synced.push(project)
    }
  }
  catch (error) {
    for (const project of synced) {
      try {
        await provisionProjectNamespace(project, prevTier)
      }
      catch (rollbackError) {
        log.error(`[billing] could not restore the ${prevTier} quotas of project ${project.id} after a failed plan change`, rollbackError)
      }
    }
    throw error
  }

  const overageCents = computeOverageCents(nextTier, Number(billing.monthlySearches ?? 0))
  await billing.update({ planTier: nextTier, overageCents })

  await auditBilling('plan_changed', teamId, billing, {
    properties: { tier: nextTier, syncedProjects: projects.length },
    changes: prevTier === nextTier ? undefined : { planTier: { from: prevTier, to: nextTier } },
  })

  return (await TeamBilling.find(billing.id))!
}

export async function updateTeamSpendCap(teamId: number, spendCapCents: number | null) {
  if (spendCapCents !== null && (!Number.isInteger(spendCapCents) || spendCapCents < 0))
    throw new HttpError(422, 'spend_cap_cents must be null or a non-negative integer.')
  const billing = await ensureTeamBilling(teamId)
  const prevCap = spendCapOf(billing)
  await billing.update({ spendCapCents, capAlertSentAt: null })

  await auditBilling('spend_cap_updated', teamId, billing, {
    properties: { spendCapCents },
    changes: prevCap === spendCapCents ? undefined : { spendCapCents: { from: prevCap, to: spendCapCents } },
  })

  return (await TeamBilling.find(billing.id))!
}
