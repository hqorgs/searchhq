import type { BillingRow, ClusterRow, SegmentRow } from '../Support/rows'
import type { PoolTierId } from '../Support/zigSearchPool'
import { config } from '@stacksjs/config'
import { db, parseSqlDateTime } from '@stacksjs/database'
import { HttpError } from '@stacksjs/error-handling'
import { log } from '@stacksjs/logging'
import { sendTeamEvent } from '../Audit/webhooks'
import BillingPeriod from '../Models/BillingPeriod'
import Cluster from '../Models/Cluster'
import ClusterUsageSegment from '../Models/ClusterUsageSegment'
import Project from '../Models/Project'
import TeamBilling from '../Models/TeamBilling'
import { auditBilling } from '../Support/audit'
import { sendOpsAlert } from '../Support/opsAlerts'
import { ADMIN_PLAN, planSpec } from '../Support/plans'
import { poolMode, provisionProjectNamespace } from '../Support/zigSearchPool'
import { announceUsage } from './notices'
import { atomically, forUpdate, run, sqlNow } from './sql'
import type { Query } from './sql'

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

/** Who an invoice is made out to. */
export interface BilledTo {
  companyName: string | null
  companyAddress: string | null
  taxId: string | null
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
  billedTo: BilledTo
}

const HOUR_MS = 3_600_000

function currentPeriodBounds(now = new Date()): { periodStart: string, periodEnd: string } {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0))
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59))
  return { periodStart: start.toISOString(), periodEnd: end.toISOString() }
}

function toMs(value: unknown, fallback: number): number {
  return parseSqlDateTime(value)?.getTime() ?? fallback
}

export const getTierSpec = planSpec

/**
 * The team's billing row for the current period. A first access inserts it
 * (`ON CONFLICT DO NOTHING`, so two at once both get the one row). Every
 * period that has ended since is closed into `billing_periods`, one invoice
 * each: a team nobody looked at for three months still owes three plan fees
 * and three months of its clusters. The CloseBillingPeriods job calls this
 * for every such team, so invoices do not wait for a visit. `settle` closes them
 * without waiting for the last usage sync: what follows must not touch a month
 * that has ended.
 */
export async function ensureTeamBilling(teamId: number, now = new Date(), settle = false) {
  let row = await TeamBilling.where('team_id', teamId).first()
  if (!row) {
    const { periodStart, periodEnd } = currentPeriodBounds(now)
    const stamp = sqlNow(now)
    await db.insertOrIgnore('team_billings', {
      team_id: teamId,
      uuid: crypto.randomUUID(),
      plan_tier: 'free',
      monthly_searches: 0,
      usage_notice_percent: 0,
      overage_cents: 0,
      period_start: periodStart,
      period_end: periodEnd,
      created_at: stamp,
      updated_at: stamp,
    } as never)
    row = await TeamBilling.where('team_id', teamId).first()
    if (!row)
      throw new HttpError(500, 'Could not create the team billing record.')
  }

  while (now.getTime() >= periodUntilMs(row) && (settle || !awaitsLastSync(teamId, periodUntilMs(row), now))) {
    await closeBillingPeriod(row, now)
    await sendClosedInvoice(teamId, String(row.periodStart))
    row = (await TeamBilling.find(row.id))!
  }
  return row
}

/** Tell the team's webhooks of an invoice. Whoever else closed the same period tells them the same once. */
async function sendClosedInvoice(teamId: number, periodStart: string): Promise<void> {
  const invoice = await findClosedInvoice(teamId, `inv_${teamId}_${periodStart.slice(0, 7)}`)
  if (!invoice)
    return
  await sendTeamEvent(teamId, 'invoice.closed', {
    id: invoice.id,
    period_start: invoice.periodStart,
    period_end: invoice.periodEnd,
    plan: invoice.planTier,
    currency: invoice.currency,
    total_cents: invoice.totalCents,
    line_items: invoice.lineItems.map(item => ({ code: item.code, description: item.description, quantity: item.quantity, unit: item.unit, unit_cents: item.unitCents, amount_cents: item.amountCents })),
  }, invoice.id)
}

/** How long an ended period waits for the usage sync to bring its last searches. */
const LAST_SYNC_WAIT_MS = 60 * 60 * 1000

/**
 * Whether searches made before the period ended may still be on the engine,
 * uncounted. Closing now would put them in the next month and use up its
 * allowance. A sync comes every five minutes; without one the period closes
 * after an hour.
 */
function awaitsLastSync(teamId: number, untilMs: number, now: Date): boolean {
  if (poolMode() !== 'live' || now.getTime() - untilMs >= LAST_SYNC_WAIT_MS)
    return false
  return run('SELECT id FROM pool_namespaces WHERE team_id = ? AND status = ? AND metered_at < ? LIMIT 1', [teamId, 'provisioned', new Date(untilMs).toISOString()]).length > 0
}

/** Close the periods that ended for teams nobody has looked at since. */
export async function closeEndedPeriods(now = new Date()): Promise<{ teams: number, failed: number }> {
  const result = { teams: 0, failed: 0 }
  for (const { team_id: teamId } of run('SELECT team_id FROM team_billings WHERE period_end < ? ORDER BY team_id', [now.toISOString()])) {
    try {
      await ensureTeamBilling(Number(teamId), now)
      result.teams++
    }
    catch (error) {
      result.failed++
      log.error(`[billing] could not close the ended periods of team ${teamId}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  return result
}

/** The moment after the period: `periodEnd` is its last whole second. */
function periodUntilMs(billing: BillingRow): number {
  return toMs(billing.periodEnd, Number.POSITIVE_INFINITY) + 1000
}

/**
 * Store the row's period and open the month after it, once: the row is
 * re-read under a lock and only the caller that still sees the old period
 * writes, so two requests at the turn of the month cannot both roll it over
 * or lose the searches made between the read and the reset. A plan change
 * waiting for the period to end takes effect here; ProvisionPendingNamespaces
 * then brings the engine's quotas in line.
 */
async function closeBillingPeriod(row: BillingRow, now: Date): Promise<void> {
  const teamId = Number(row.team_id)
  const oldStart = String(row.periodStart)
  const oldEnd = String(row.periodEnd)
  const untilMs = periodUntilMs(row)
  const dedicated = await dedicatedLineItems(teamId, row.planTier, toMs(oldStart, untilMs), untilMs)
  const { periodStart, periodEnd } = currentPeriodBounds(new Date(untilMs))

  await atomically((query) => {
    const [current] = query(`SELECT plan_tier, pending_plan_tier, plan_fee_cents, stripe_customer_id, monthly_searches, period_end, company_name, company_address, tax_id FROM team_billings WHERE id = ?${forUpdate()}`, [row.id])
    if (!current || String(current.period_end) !== oldEnd)
      return

    const tier = getTierSpec(String(current.plan_tier ?? 'free'))
    const searches = Number(current.monthly_searches ?? 0)
    const lineItems = [...poolLineItems(tier, searches, current.plan_fee_cents), ...dedicated]
    const overageCents = computeOverageCents(tier.id as PoolTierId, searches)
    const dedicatedCents = dedicated.reduce((sum, item) => sum + item.amountCents, 0)
    const totalCents = lineItems.reduce((sum, item) => sum + item.amountCents, 0)
    const stamp = sqlNow(now)

    storePeriod(query, [teamId, oldStart, oldEnd, tier.id, searches, overageCents, dedicatedCents, totalCents, JSON.stringify(lineItems), current.stripe_customer_id, billedToSnapshot(current), stamp, stamp])
    query(`UPDATE team_billings SET plan_tier = ?, pending_plan_tier = NULL, plan_fee_cents = NULL, monthly_searches = 0, overage_cents = 0, usage_notice_percent = 0, cap_alert_sent_at = NULL, period_start = ?, period_end = ?, updated_at = ? WHERE id = ?`, [current.pending_plan_tier || current.plan_tier, periodStart, periodEnd, stamp, row.id])
  })
}

/** The details as they are when an invoice closes; null while there are none, so ones filled in later still count. */
function billedToSnapshot(row: Record<string, unknown>): string | null {
  const text = (value: unknown): string | null => value ? String(value) : null
  const billedTo: BilledTo = { companyName: text(row.company_name), companyAddress: text(row.company_address), taxId: text(row.tax_id) }
  return Object.values(billedTo).some(Boolean) ? JSON.stringify(billedTo) : null
}

function storePeriod(query: Query, values: unknown[]): void {
  query(`INSERT INTO billing_periods (team_id, period_start, period_end, plan_tier, searches, overage_cents, dedicated_cents, total_cents, line_items, stripe_customer_id, billed_to, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (team_id, period_start) DO NOTHING`, values)
}

/** A team is being deleted: keep what it still owes for this month as its last invoice. */
export async function recordFinalInvoice(teamId: number): Promise<void> {
  if (!run('SELECT id FROM team_billings WHERE team_id = ?', [teamId]).length)
    return
  const now = new Date()
  const billing = await ensureTeamBilling(teamId, now, true)
  const { lineItems, totalCents, planTier } = await calculateInvoicePreview(billing, teamId)
  if (totalCents === 0)
    return
  const searches = Number(billing.monthlySearches ?? 0)
  const overageCents = computeOverageCents(planTier, searches)
  const dedicatedCents = lineItems.filter(item => item.code.startsWith('cluster.')).reduce((sum, item) => sum + item.amountCents, 0)
  storePeriod(run, [teamId, String(billing.periodStart), now.toISOString(), planTier, searches, overageCents, dedicatedCents, totalCents, JSON.stringify(lineItems), billing.stripeCustomerId ?? null, null, sqlNow(now), sqlNow(now)])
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

/** What this period's plan costs: less than its monthly price in a month it started or grew in. */
function planFeeCents(tier: ReturnType<typeof getTierSpec>, stored: unknown): number {
  return stored === null || stored === undefined ? tier.monthlyCents : Number(stored)
}

function poolLineItems(tier: ReturnType<typeof getTierSpec>, searches: number, storedFee: unknown): InvoiceLineItem[] {
  const feeCents = planFeeCents(tier, storedFee)
  const lineItems: InvoiceLineItem[] = [
    {
      id: `pool.${tier.id}`,
      code: `pool.${tier.id}`,
      description: `${tier.name} shared pool (${tier.includedSearches === 0 ? 'unlimited searches' : `${tier.includedSearches.toLocaleString()} searches included`})${feeCents === tier.monthlyCents ? '' : ', for part of the month'}`,
      quantity: 1,
      unit: 'month',
      unitCents: feeCents,
      amountCents: feeCents,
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

function clusterRate(cluster: ClusterRow): { nodes: number, rateCents: number } {
  const nodes = 1 + Number(cluster.replicas ?? 0)
  return { nodes, rateCents: Number(cluster.hourlyCents ?? 0) * nodes }
}

interface SegmentStart { at: Date, runningSince: string }

/** Insert the cluster's open segment. A second one is refused by the table's unique index. */
function insertSegment(query: Query, cluster: ClusterRow, { at, runningSince }: SegmentStart): void {
  const { nodes, rateCents } = clusterRate(cluster)
  const stamp = sqlNow()
  query(
    'INSERT INTO cluster_usage_segments (cluster_id, team_id, size, nodes, rate_cents, running_since, started_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING',
    [Number(cluster.id), Number(cluster.team_id), String(cluster.size), nodes, rateCents, runningSince, at.toISOString(), stamp, stamp],
  )
}

/** Start billing a cluster at its current size: call once it is running. */
export async function openClusterSegment(cluster: ClusterRow, at = new Date()) {
  insertSegment(run, cluster, { at, runningSince: at.toISOString() })
  return (await ClusterUsageSegment.where('cluster_id', Number(cluster.id)).whereNull('ended_at').first())!
}

/** Stop billing a cluster. A no-op for one that never started. */
export async function closeClusterSegment(clusterId: number, at = new Date()): Promise<void> {
  run('UPDATE cluster_usage_segments SET ended_at = ?, updated_at = ? WHERE cluster_id = ? AND ended_at IS NULL', [at.toISOString(), sqlNow(), clusterId])
}

/** After a resize: bill at the new price from now on, if the cluster is running. */
export async function repriceClusterSegment(cluster: ClusterRow, at = new Date()): Promise<void> {
  const { nodes, rateCents } = clusterRate(cluster)
  await atomically((query) => {
    const [open] = query(`SELECT id, size, nodes, rate_cents, started_at, running_since FROM cluster_usage_segments WHERE cluster_id = ? AND ended_at IS NULL${forUpdate()}`, [Number(cluster.id)])
    if (!open || (Number(open.rate_cents) === rateCents && Number(open.nodes) === nodes && String(open.size) === String(cluster.size)))
      return
    query('UPDATE cluster_usage_segments SET ended_at = ?, updated_at = ? WHERE id = ?', [at.toISOString(), sqlNow(), open.id])
    insertSegment(query, cluster, { at, runningSince: String(open.running_since ?? open.started_at) })
  })
}

/**
 * The hours each of a cluster's segments is billed for in [fromMs, untilMs).
 * Hours are counted from the moment the cluster started. A started hour is
 * billed once, in the period it starts in, at the highest price the cluster
 * had during it: three resizes in ten minutes are one hour, not four.
 */
function billedHours(segments: SegmentRow[], fromMs: number, untilMs: number): Map<number, number> {
  const spans = segments.map(segment => ({
    id: Number(segment.id),
    startMs: toMs(segment.startedAt, untilMs),
    endMs: Math.min(toMs(segment.endedAt, untilMs), untilMs),
    sinceMs: toMs(segment.runningSince ?? segment.startedAt, untilMs),
    rate: Number(segment.rateCents),
  }))
  const hours = new Map<number, number>()
  for (const sinceMs of new Set(spans.map(span => span.sinceMs))) {
    const sameRun = spans.filter(span => span.sinceMs === sinceMs && span.endMs > span.startMs)
    const stoppedMs = Math.max(...sameRun.map(span => span.endMs))
    let hourMs = sinceMs + Math.max(0, Math.ceil((fromMs - sinceMs) / HOUR_MS)) * HOUR_MS
    for (; hourMs < stoppedMs; hourMs += HOUR_MS) {
      const during = sameRun.filter(span => span.startMs < hourMs + HOUR_MS && span.endMs > hourMs)
      const dearest = during.reduce<typeof during[number] | null>((best, span) => best && best.rate >= span.rate ? best : span, null)
      if (dearest)
        hours.set(dearest.id, (hours.get(dearest.id) ?? 0) + 1)
    }
  }
  return hours
}

/** What the team's clusters ran and cost. On the Admin plan they cost nothing, and their hours are still listed. */
async function dedicatedLineItems(teamId: number, plan: unknown, fromMs: number, untilMs: number): Promise<InvoiceLineItem[]> {
  // Times are ISO 8601 in UTC, which sort as text.
  const running = await ClusterUsageSegment.where('team_id', teamId).where('started_at', '<', new Date(untilMs).toISOString()).whereNull('ended_at').get()
  const ended = await ClusterUsageSegment.where('team_id', teamId).where('ended_at', '>', new Date(fromMs).toISOString()).get()
  const segments = [...ended, ...running].sort((a, b) => Number(a.id) - Number(b.id))
  if (!segments.length)
    return []
  const clusters = new Map<number, ClusterRow>()
  for (const cluster of await Cluster.where('team_id', teamId).get())
    clusters.set(Number(cluster.id), cluster)

  const hours = new Map<number, number>()
  for (const clusterId of new Set(segments.map(segment => Number(segment.cluster_id)))) {
    for (const [id, count] of billedHours(segments.filter(segment => Number(segment.cluster_id) === clusterId), fromMs, untilMs))
      hours.set(id, count)
  }

  const items: InvoiceLineItem[] = []
  for (const segment of segments) {
    const quantity = hours.get(Number(segment.id)) ?? 0
    if (quantity === 0)
      continue
    const cluster = clusters.get(Number(segment.cluster_id))
    const nodes = Number(segment.nodes)
    const rate = plan === ADMIN_PLAN ? 0 : Number(segment.rateCents)
    items.push({
      // One line per segment: a resized cluster has several in a period, all
      // under its own code.
      id: `segment.${segment.id}`,
      code: `cluster.${cluster?.slug ?? segment.cluster_id}`,
      description: `Dedicated cluster "${cluster?.name ?? 'deleted'}" (${segment.size} × ${nodes} node${nodes === 1 ? '' : 's'}${cluster?.region ? `, ${cluster.region}` : ''})`,
      quantity,
      unit: 'hour',
      unitCents: rate,
      amountCents: quantity * rate,
    })
  }
  return items
}

function periodWindow(billing: BillingRow): { fromMs: number, untilMs: number } {
  const now = Date.now()
  return { fromMs: toMs(billing.periodStart, now), untilMs: Math.min(now, periodUntilMs(billing)) }
}

/** Dedicated cluster charges so far this period, in cents. */
export async function dedicatedCentsSoFar(teamId: number, billing: BillingRow): Promise<number> {
  const { fromMs, untilMs } = periodWindow(billing)
  return (await dedicatedLineItems(teamId, billing.planTier, fromMs, untilMs)).reduce((sum, item) => sum + item.amountCents, 0)
}

/** Dedicated cluster hours so far this period, every cluster together. */
export async function dedicatedHoursSoFar(teamId: number, billing: BillingRow): Promise<number> {
  const { fromMs, untilMs } = periodWindow(billing)
  return (await dedicatedLineItems(teamId, billing.planTier, fromMs, untilMs)).reduce((sum, item) => sum + item.quantity, 0)
}

function spendCapOf(billing: Pick<BillingRow, 'spendCapCents'>): number | null {
  return billing.spendCapCents === null || billing.spendCapCents === undefined ? null : Number(billing.spendCapCents)
}

export async function calculateInvoicePreview(billing: BillingRow, teamId: number): Promise<InvoicePreview> {
  const tier = getTierSpec(String(billing.planTier ?? 'free'))
  const { fromMs, untilMs } = periodWindow(billing)
  const lineItems = [
    ...poolLineItems(tier, Number(billing.monthlySearches ?? 0), billing.planFeeCents),
    ...await dedicatedLineItems(teamId, billing.planTier, fromMs, untilMs),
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
    billedTo: billedToOf(billing),
  }
}

export function billedToOf(billing: Pick<BillingRow, 'companyName' | 'companyAddress' | 'taxId'>): BilledTo {
  return { companyName: billing.companyName || null, companyAddress: billing.companyAddress || null, taxId: billing.taxId || null }
}

type PeriodRow = NonNullable<Awaited<ReturnType<typeof BillingPeriod.find>>>

const INVOICES_A_PAGE = 24

/**
 * Closed periods, newest first, shaped like the upcoming invoice: those before
 * the month `before` (`YYYY-MM`), or the latest. `more` says whether there are
 * older ones still.
 */
export async function listClosedInvoices(teamId: number, before?: string): Promise<{ invoices: InvoicePreview[], more: boolean }> {
  let query = BillingPeriod.where('team_id', teamId)
  if (before)
    query = query.where('period_start', '<', `${before}-01`)
  const periods = await query.orderByDesc('period_start').limit(INVOICES_A_PAGE + 1).get()
  const billedTo = await currentBilledTo(teamId)
  return { invoices: periods.slice(0, INVOICES_A_PAGE).map(period => closedInvoice(period, teamId, billedTo)), more: periods.length > INVOICES_A_PAGE }
}

/** One closed invoice by its id (`inv_12_2026-11`); null when the team has no such one. */
export async function findClosedInvoice(teamId: number, id: string): Promise<InvoicePreview | null> {
  const [, team, month] = /^inv_(\d+)_(\d{4}-\d{2})$/.exec(id) ?? []
  if (!month || Number(team) !== teamId)
    return null
  const period = await BillingPeriod.where('team_id', teamId).where('period_start', 'like', `${month}%`).first()
  return period ? closedInvoice(period, teamId, await currentBilledTo(teamId)) : null
}

/** Read as it is: `ensureTeamBilling` would close periods, and closing one reads this. */
async function currentBilledTo(teamId: number): Promise<BilledTo> {
  const billing = await TeamBilling.where('team_id', teamId).first()
  return billedToOf(billing ?? { companyName: null, companyAddress: null, taxId: null } as never)
}

/** `now` stands in for who it was made out to when nothing was filled in as it closed. */
function closedInvoice(period: PeriodRow, teamId: number, now: BilledTo): InvoicePreview {
  const stored = <T>(json: unknown, otherwise: T): T => {
    try {
      return json ? JSON.parse(String(json)) as T : otherwise
    }
    catch {
      return otherwise
    }
  }
  const totalCents = Number(period.totalCents ?? 0)
  return {
    id: `inv_${teamId}_${String(period.periodStart).slice(0, 7)}`,
    status: 'closed',
    periodStart: String(period.periodStart),
    periodEnd: String(period.periodEnd),
    currency: 'usd',
    planTier: getTierSpec(String(period.planTier)).id as PoolTierId,
    lineItems: stored<InvoiceLineItem[]>(period.lineItems, []),
    subtotalCents: totalCents,
    totalCents,
    spendCapCents: null,
    capReached: false,
    capPercent: null,
    billedTo: stored<BilledTo>(period.billedTo, now),
  }
}

// ---------------------------------------------------------------------------
// Search metering
// ---------------------------------------------------------------------------

/**
 * The most searches the period can reach: the free tier's included searches,
 * or what the spend cap leaves room for after the plan fee and the dedicated
 * charges so far. Null when nothing limits it.
 */
function searchLimit(tier: ReturnType<typeof getTierSpec>, feeCents: number, spendCapCents: number | null, dedicatedCents: number): { limit: number | null, by: 'free' | 'cap' | null } {
  const freeLimit = tier.allowOverage ? null : tier.includedSearches
  let capLimit: number | null = null
  if (spendCapCents !== null) {
    const budget = spendCapCents - feeCents - dedicatedCents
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

export interface UsageLimit {
  /** What stops the team's searches: the plan's included searches or its own spend cap. */
  by: 'free' | 'cap'
  /** How much of it is used, 0 to 100. */
  percent: number
  /** The next search is over the limit: the dashboard refuses it, and API searches are reported to ops. */
  reached: boolean
  message: string
}

/** How close the team is to the limit that would stop its searches; null when none can. */
export function usageLimit(billing: Pick<BillingRow, 'planTier' | 'planFeeCents' | 'spendCapCents' | 'monthlySearches'>, dedicatedCents: number): UsageLimit | null {
  const tier = getTierSpec(String(billing.planTier ?? 'free'))
  const searches = Number(billing.monthlySearches ?? 0)
  const spendCapCents = spendCapOf(billing)
  const feeCents = planFeeCents(tier, billing.planFeeCents)
  const { limit, by } = searchLimit(tier, feeCents, spendCapCents, dedicatedCents)
  if (limit === null || by === null)
    return null
  const reached = searches + 1 > limit
  if (by === 'free') {
    const percent = reached ? 100 : Math.floor(searches / tier.includedSearches * 100)
    return { by, percent, reached, message: reached ? freeLimitReason(tier) : `${percent}% of this month's ${tier.includedSearches.toLocaleString('en-US')} searches are used. Past that, searching in the dashboard stops until the next period. API searches keep working.` }
  }
  const spentCents = feeCents + dedicatedCents + computeOverageCents(tier.id as PoolTierId, searches)
  const percent = reached ? 100 : Math.min(99, Math.floor(spentCents / Math.max(1, Number(spendCapCents)) * 100))
  return { by, percent, reached, message: reached ? CAP_REASON : `${percent}% of your monthly spend cap is used. Past it, searching in the dashboard stops until you raise it or the next period starts. API searches keep working and are billed.` }
}

/** Email the team once at 80% and once at 100% of its limit, each period. */
async function noticeUsage(billing: BillingRow, teamId: number, searches: number, dedicatedCents: number, refused = false): Promise<void> {
  const limit = usageLimit({ planTier: billing.planTier, planFeeCents: billing.planFeeCents, spendCapCents: billing.spendCapCents, monthlySearches: searches }, dedicatedCents)
  const percent = refused || limit?.reached ? 100 : limit && limit.percent >= 80 ? 80 : 0
  if (percent > Number(billing.usageNoticePercent ?? 0))
    await announceUsage(teamId, Number(billing.id), percent)
}

function freeLimitReason(tier: ReturnType<typeof getTierSpec>): string {
  return `Free tier monthly search limit (${tier.includedSearches.toLocaleString('en-US')}) reached. Searching in the dashboard stops until the next period. API searches keep working.`
}

const CAP_REASON = 'Monthly spend cap reached. Raise your spend cap in Billing to continue.'

/** Tell ops a team reached its spend cap. */
async function alertSpendCap(billing: BillingRow, teamId: number, tier: ReturnType<typeof getTierSpec>, dedicatedCents: number, searches: number): Promise<void> {
  const spendCapCents = Number(spendCapOf(billing))
  const projectedTotal = planFeeCents(tier, billing.planFeeCents) + computeOverageCents(tier.id as PoolTierId, searches) + dedicatedCents
  await alertOnceAPeriod(billing, {
    severity: 'warning',
    category: 'billing',
    teamId,
    subject: `Spend cap reached for team ${teamId}`,
    message: `Projected usage ($${(projectedTotal / 100).toFixed(2)}) exceeds configured spend cap ($${(spendCapCents / 100).toFixed(2)}).`,
    details: { teamId, currentTotal: projectedTotal, spendCapCents, planTier: tier.id, dedicatedCents },
  })
}

/** API searches are served past the Free limit, which is a gift until it is a load: ops hears at this many times the limit. */
const FREE_ALERT_FACTOR = 3

async function alertFreeUse(billing: BillingRow, teamId: number, tier: ReturnType<typeof getTierSpec>, searches: number): Promise<void> {
  await alertOnceAPeriod(billing, {
    severity: 'warning',
    category: 'billing',
    teamId,
    subject: `Team ${teamId} is far past the ${tier.name} limit`,
    message: `It has made ${searches.toLocaleString('en-US')} searches this month; the plan includes ${tier.includedSearches.toLocaleString('en-US')}. API searches are not stopped, so talk to the team or revoke its keys if the pool suffers.`,
    details: { teamId, searches, includedSearches: tier.includedSearches },
  })
}

/**
 * One alert about a team's use for each period. The claim is one conditional
 * UPDATE so concurrent searches send one alert, and it is given back when the
 * alert could not be delivered, so the next search retries it.
 */
async function alertOnceAPeriod(billing: BillingRow, about: Parameters<typeof sendOpsAlert>[0]): Promise<void> {
  const claimed = run('UPDATE team_billings SET cap_alert_sent_at = ? WHERE id = ? AND cap_alert_sent_at IS NULL RETURNING id', [new Date().toISOString(), billing.id])
  if (!claimed.length)
    return
  let delivered = false
  try {
    delivered = (await sendOpsAlert(about)).delivered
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
  // Cluster hours only matter to a spend cap, so a team without one is spared reading them.
  const dedicatedCents = spendCapOf(billing) === null ? 0 : await dedicatedCentsSoFar(teamId, billing)
  // A month that has ended and waits for its last sync limits nothing: the team has a new one.
  const ended = Date.now() >= periodUntilMs(billing)
  const { limit, by } = ended ? { limit: null, by: null } : searchLimit(tier, planFeeCents(tier, billing.planFeeCents), spendCapOf(billing), dedicatedCents)

  const rows = limit === null
    ? run('UPDATE team_billings SET monthly_searches = monthly_searches + ?, updated_at = ? WHERE id = ? RETURNING monthly_searches', [count, sqlNow(), billing.id])
    : run('UPDATE team_billings SET monthly_searches = monthly_searches + ?, updated_at = ? WHERE id = ? AND monthly_searches + ? <= ? RETURNING monthly_searches', [count, sqlNow(), billing.id, count, limit])

  if (!rows.length) {
    // Only when this one search is refused: a batch can overshoot a limit that is not used up.
    await noticeUsage(billing, teamId, Number(billing.monthlySearches ?? 0), dedicatedCents, count === 1)
    if (by === 'cap') {
      await alertSpendCap(billing, teamId, tier, dedicatedCents, Number(billing.monthlySearches ?? 0) + count)
      return { allowed: false, reason: CAP_REASON }
    }
    return { allowed: false, reason: freeLimitReason(tier) }
  }

  const searches = Number(rows[0]?.monthly_searches ?? 0)
  await noticeUsage(billing, teamId, searches, dedicatedCents)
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
 * `claim` runs in the same transaction and says whether these searches are
 * still unbilled: the engine's counter moves with the bill, or neither does.
 */
export async function recordServedSearches(teamId: number, count: number, claim: (query: Query) => boolean = () => true): Promise<{ recorded: boolean, overLimit: boolean }> {
  if (!Number.isSafeInteger(count) || count < 0)
    return { recorded: false, overLimit: false }
  const billing = await ensureTeamBilling(teamId)
  const tier = getTierSpec(String(billing.planTier ?? 'free'))
  const searches = await atomically((query) => {
    if (!claim(query))
      return null
    const [row] = query('UPDATE team_billings SET monthly_searches = monthly_searches + ?, updated_at = ? WHERE id = ? RETURNING monthly_searches', [count, sqlNow(), billing.id])
    return Number(row?.monthly_searches ?? 0)
  })
  if (searches === null)
    return { recorded: false, overLimit: false }
  if (count === 0)
    return { recorded: true, overLimit: false }

  const dedicatedCents = await dedicatedCentsSoFar(teamId, billing)
  await noticeUsage(billing, teamId, searches, dedicatedCents)
  const { limit, by } = searchLimit(tier, planFeeCents(tier, billing.planFeeCents), spendCapOf(billing), dedicatedCents)
  if (limit === null || searches <= limit)
    return { recorded: true, overLimit: false }
  if (by === 'cap')
    await alertSpendCap(billing, teamId, tier, dedicatedCents, searches)
  else if (searches >= tier.includedSearches * FREE_ALERT_FACTOR)
    await alertFreeUse(billing, teamId, tier, searches)
  return { recorded: true, overLimit: true }
}

// ---------------------------------------------------------------------------
// Plan and spend cap changes
// ---------------------------------------------------------------------------

/**
 * Move a team to another tier. A dearer one starts now, and its fee replaces
 * the old one for the month. A cheaper one starts with the next period: the
 * team has this month's plan until then, and owes for it. Choosing the current
 * plan again cancels a change that is waiting.
 *
 * On the way up every active project's namespace gets the new quotas first; if
 * one fails, the ones already changed go back to the old tier and the plan is
 * left as it was. Paid tiers are only reached by paying: app/Billing/stripe.ts
 * calls this with what a subscription is for. Stripe charges for the part of
 * the month from `startedAt` on, and so does this; left out, the month is
 * charged in full.
 */
export async function changeTeamPlan(teamId: number, tierId: string, { startedAt }: { startedAt?: Date } = {}) {
  const tiers = config.searchhq.pool.tiers
  if (!(tierId in tiers))
    throw new HttpError(422, `Unknown plan tier "${tierId}". Choose one of: ${Object.keys(tiers).join(', ')}.`)

  const billing = await ensureTeamBilling(teamId, new Date(), true)
  const prevTier = String(billing.planTier ?? 'free') as PoolTierId
  const nextTier = tierId as PoolTierId

  if (getTierSpec(nextTier).monthlyCents < getTierSpec(prevTier).monthlyCents || nextTier === prevTier) {
    const prevPending = billing.pendingPlanTier ? String(billing.pendingPlanTier) : null
    const pending = nextTier === prevTier ? null : nextTier
    if (pending !== prevPending) {
      await billing.update({ pendingPlanTier: pending })
      await auditBilling('plan_changed', teamId, billing, {
        properties: { tier: nextTier, startsAt: pending ? new Date(periodUntilMs(billing)).toISOString() : null },
        changes: { pendingPlanTier: { from: prevPending, to: pending } },
      })
    }
    return (await TeamBilling.find(billing.id))!
  }

  const projects = (await Project.where('team_id', teamId).get()).filter(p => !p.archivedAt)
  const synced: typeof projects = []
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

  let fee: number | null = null
  if (startedAt) {
    const [from, until] = [toMs(billing.periodStart, 0), periodUntilMs(billing)]
    const share = Math.min(1, Math.max(0, (until - startedAt.getTime()) / (until - from)))
    fee = planFeeCents(getTierSpec(prevTier), billing.planFeeCents) + Math.round((getTierSpec(nextTier).monthlyCents - getTierSpec(prevTier).monthlyCents) * share)
  }
  await billing.update({ planTier: nextTier, pendingPlanTier: null, planFeeCents: fee, usageNoticePercent: 0, capAlertSentAt: null })

  await auditBilling('plan_changed', teamId, billing, {
    properties: { tier: nextTier, syncedProjects: projects.length },
    changes: { planTier: { from: prevTier, to: nextTier } },
  })

  return (await TeamBilling.find(billing.id))!
}

export async function updateTeamSpendCap(teamId: number, spendCapCents: number | null) {
  if (spendCapCents !== null && (!Number.isInteger(spendCapCents) || spendCapCents < 0))
    throw new HttpError(422, 'spend_cap_cents must be null or a non-negative integer.')
  const billing = await ensureTeamBilling(teamId)
  const prevCap = spendCapOf(billing)
  await billing.update({ spendCapCents, capAlertSentAt: null, usageNoticePercent: 0 })

  await auditBilling('spend_cap_updated', teamId, billing, {
    properties: { spendCapCents },
    changes: prevCap === spendCapCents ? undefined : { spendCapCents: { from: prevCap, to: spendCapCents } },
  })

  return (await TeamBilling.find(billing.id))!
}

/** Where notices about the bill go instead of to everyone who manages billing; null for them again. */
export async function updateBillingEmail(teamId: number, billingEmail: string | null) {
  const billing = await ensureTeamBilling(teamId)
  const before = billing.billingEmail ? String(billing.billingEmail) : null
  if (before !== billingEmail) {
    await billing.update({ billingEmail })
    await auditBilling('billing_email_updated', teamId, billing, { changes: { billingEmail: { from: before, to: billingEmail } } })
  }
  return (await TeamBilling.find(billing.id))!
}

/** Who the team's invoices are made out to. One that closed with other details keeps them. */
export async function updateBilledTo(teamId: number, details: BilledTo): Promise<BilledTo> {
  const billing = await ensureTeamBilling(teamId)
  const before = billedToOf(billing)
  const fields = (Object.keys(before) as Array<keyof BilledTo>).filter(field => before[field] !== details[field])
  if (fields.length > 0) {
    await billing.update(details as never)
    // Which ones, not what they say: the log is read, exported and sent on by more people than the invoice.
    await auditBilling('details_updated', teamId, billing, { properties: { fields } })
  }
  return details
}
