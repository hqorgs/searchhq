import type { PoolTierId } from '../Support/zigSearchPool'
import { config } from '@stacksjs/config'
import { HttpError } from '@stacksjs/error-handling'
import Cluster from '../Models/Cluster'
import Project from '../Models/Project'
import TeamBilling from '../Models/TeamBilling'
import { auditBilling } from '../Support/audit'
import { sendOpsAlert } from '../Support/opsAlerts'
import { provisionProjectNamespace } from '../Support/zigSearchPool'

export interface InvoiceLineItem {
  code: string
  description: string
  quantity: number
  unit: string
  unitCents: number
  amountCents: number
}

export interface InvoicePreview {
  id: string
  status: 'upcoming' | 'paid'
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

function currentPeriodBounds(now = new Date()): { periodStart: string, periodEnd: string } {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0))
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59))
  return { periodStart: start.toISOString(), periodEnd: end.toISOString() }
}

export function getTierSpec(tier: string) {
  const tiers = config.searchhq.pool.tiers
  const key = (tier in tiers ? tier : 'free') as PoolTierId
  return tiers[key]
}

export async function ensureTeamBilling(teamId: number, now = new Date()) {
  const existing = await TeamBilling.where('team_id', teamId).first()
  if (existing) {
    const existingEndMs = existing.periodEnd ? new Date(String(existing.periodEnd)).getTime() : Number.NaN
    if (Number.isFinite(existingEndMs) && now.getTime() > existingEndMs) {
      const { periodStart, periodEnd } = currentPeriodBounds(now)
      await existing.update({
        monthlySearches: 0,
        dedicatedHours: 0,
        overageCents: 0,
        capAlertSentAt: null,
        periodStart,
        periodEnd,
      })
      return (await TeamBilling.find(existing.id))!
    }
    return existing
  }
  const { periodStart, periodEnd } = currentPeriodBounds(now)
  return await TeamBilling.create({
    team_id: teamId,
    planTier: 'free',
    spendCapCents: null,
    monthlySearches: 0,
    dedicatedHours: 0,
    overageCents: 0,
    periodStart,
    periodEnd,
  })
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

export async function calculateInvoicePreview(billing: any, teamId: number): Promise<InvoicePreview> {
  const tier = getTierSpec(String(billing.planTier ?? 'free'))
  const searches = Number(billing.monthlySearches ?? 0)
  const overageCents = computeOverageCents(tier.id as PoolTierId, searches)
  const lineItems: InvoiceLineItem[] = [
    {
      code: `pool.${tier.id}`,
      description: `${tier.name} shared pool (${tier.includedSearches.toLocaleString()} searches included)`,
      quantity: 1,
      unit: 'month',
      unitCents: tier.monthlyCents,
      amountCents: tier.monthlyCents,
    },
  ]

  if (overageCents > 0) {
    const blocks = Math.ceil(Math.max(0, searches - tier.includedSearches) / 100_000)
    lineItems.push({
      code: 'pool.overage',
      description: 'Shared pool search overage',
      quantity: blocks,
      unit: '100k searches',
      unitCents: tier.overageCentsPer100k,
      amountCents: overageCents,
    })
  }

  const activeClusters = (await Cluster.where('team_id', teamId).get()).filter((c: any) => !c.deletedAt && c.status !== 'deleted')
  const recordedHours = Number(billing.dedicatedHours ?? 0)
  const periodStartMs = billing.periodStart ? new Date(String(billing.periodStart)).getTime() : Date.now()
  const periodEndMs = billing.periodEnd ? new Date(String(billing.periodEnd)).getTime() : Date.now()
  const effectiveNowMs = Number.isFinite(periodEndMs) ? Math.min(Date.now(), periodEndMs) : Date.now()
  for (const cluster of activeClusters) {
    const nodes = 1 + Number(cluster.replicas ?? 0)
    const rate = Number(cluster.hourlyCents ?? 0) * nodes
    const rawCreatedMs = cluster.created_at ? new Date(String(cluster.created_at)).getTime() : effectiveNowMs
    const createdMs = Number.isFinite(rawCreatedMs) ? rawCreatedMs : effectiveNowMs
    const billableStartMs = Number.isFinite(periodStartMs) ? Math.max(createdMs, periodStartMs) : createdMs
    const elapsedHours = Math.max(1, Math.ceil(Math.max(0, effectiveNowMs - billableStartMs) / 3_600_000))
    const hours = Math.max(elapsedHours, recordedHours)
    lineItems.push({
      code: `cluster.${cluster.slug}`,
      description: `Dedicated cluster "${cluster.name}" (${cluster.size} × ${nodes} node${nodes === 1 ? '' : 's'}, ${cluster.region})`,
      quantity: hours,
      unit: 'hour',
      unitCents: rate,
      amountCents: hours * rate,
    })
  }

  const subtotalCents = lineItems.reduce((sum, item) => sum + item.amountCents, 0)
  const spendCapCents = billing.spendCapCents === null || billing.spendCapCents === undefined
    ? null
    : Number(billing.spendCapCents)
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

export async function recordSearchUsage(teamId: number, count = 1): Promise<{ allowed: boolean, reason?: string }> {
  if (!Number.isSafeInteger(count) || count < 1)
    throw new HttpError(422, 'Search usage increment must be a positive whole number.')

  const billing = await ensureTeamBilling(teamId)
  const tier = getTierSpec(String(billing.planTier ?? 'free'))
  const nextSearches = Number(billing.monthlySearches ?? 0) + count

  // Free tier enforces a hard stop at includedSearches without charging.
  if (!tier.allowOverage && nextSearches > tier.includedSearches) {
    return { allowed: false, reason: `Free tier monthly search limit (${tier.includedSearches.toLocaleString()}) reached.` }
  }

  const overageCents = computeOverageCents(tier.id as PoolTierId, nextSearches)
  const spendCapCents = billing.spendCapCents === null || billing.spendCapCents === undefined ? null : Number(billing.spendCapCents)
  const projectedTotal = tier.monthlyCents + overageCents

  // Enforce spend cap BEFORE persisting usage so rejected calls never inflate billed searches.
  if (spendCapCents !== null && projectedTotal > spendCapCents) {
    if (!billing.capAlertSentAt) {
      await billing.update({ capAlertSentAt: new Date().toISOString() })
      await sendOpsAlert({
        severity: 'warning',
        category: 'billing',
        teamId,
        subject: `Spend cap reached for team ${teamId}`,
        message: `Projected usage ($${(projectedTotal / 100).toFixed(2)}) exceeds configured spend cap ($${(spendCapCents / 100).toFixed(2)}).`,
        details: { teamId, currentTotal: projectedTotal, spendCapCents, planTier: tier.id },
      })
    }
    return { allowed: false, reason: 'Monthly spend cap reached. Raise your spend cap in Billing to continue.' }
  }

  await billing.update({ monthlySearches: nextSearches, overageCents })
  return { allowed: true }
}

export async function changeTeamPlan(teamId: number, tierId: string) {
  const tiers = config.searchhq.pool.tiers
  if (!(tierId in tiers))
    throw new HttpError(422, `Unknown plan tier "${tierId}". Choose one of: ${Object.keys(tiers).join(', ')}.`)

  const billing = await ensureTeamBilling(teamId)
  const prevTier = String(billing.planTier ?? 'free')
  const nextTier = tierId as PoolTierId
  const overageCents = computeOverageCents(nextTier, Number(billing.monthlySearches ?? 0))
  await billing.update({ planTier: nextTier, overageCents })

  // Push updated quotas to every active project namespace for this team.
  const projects = (await Project.where('team_id', teamId).get()).filter((p: any) => !p.archivedAt)
  for (const project of projects)
    await provisionProjectNamespace(project, nextTier)

  await auditBilling('plan_changed', teamId, billing, {
    properties: { tier: nextTier, syncedProjects: projects.length },
    changes: prevTier === nextTier ? undefined : { planTier: { from: prevTier, to: nextTier } },
  }).catch(() => {})

  return (await TeamBilling.find(billing.id))!
}

export async function updateTeamSpendCap(teamId: number, spendCapCents: number | null) {
  if (spendCapCents !== null && (!Number.isInteger(spendCapCents) || spendCapCents < 0))
    throw new HttpError(422, 'spend_cap_cents must be null or a non-negative integer.')
  const billing = await ensureTeamBilling(teamId)
  const prevCap = billing.spendCapCents === null || billing.spendCapCents === undefined ? null : Number(billing.spendCapCents)
  await billing.update({ spendCapCents, capAlertSentAt: null })

  await auditBilling('spend_cap_updated', teamId, billing, {
    properties: { spendCapCents },
    changes: prevCap === spendCapCents ? undefined : { spendCapCents: { from: prevCap, to: spendCapCents } },
  }).catch(() => {})

  return (await TeamBilling.find(billing.id))!
}
