import type { Row } from './sql'
import { config } from '@stacksjs/config'
import { parseSqlDateTime } from '@stacksjs/database'
import { log } from '@stacksjs/logging'
import { invoiceOverageSlice, invoicePendingOverage, licensedItem, reportOverageSlice, stripe } from '@stacksjs/payments'
import saas from '../../config/saas'
import { getTierSpec } from './billing'
import { billingReady, isEnding, keepsPlan } from './stripe'
import { run } from './sql'

/**
 * Sending what a month's usage came to to Stripe, which charges for it.
 *
 * Each closed period is sent once, whole: only then is it known which plan's
 * allowance it had, and what Stripe charges is what the period says.
 *
 * Stripe adds usage to the invoice of the month it was in for as long as that
 * invoice is a draft, an hour or so. It accepts later usage too, and never
 * charges for it. So usage that comes too late, or belongs to a subscription
 * that has ended, goes on an invoice as lines of its own instead.
 */

const SEARCHES_PER_BLOCK = 100_000

/** Stripe takes a while to add up what it is sent, so do not count on a draft's last minutes. */
const DRAFT_MARGIN_MS = 10 * 60_000

type Path = 'meter' | 'next invoice' | 'own invoice'

interface Usage { meter: string, priceKey: string, units: number, description: string }

/** What a period has to be charged for besides its plan, in the units of the Stripe meters in config/saas.ts. */
export function usageOf(period: Row): Usage[] {
  const tier = getTierSpec(String(period.plan_tier))
  const month = String(period.period_start).slice(0, 7)
  // A cent is a cent on every plan. A team that left its paid one can still have a cluster.
  const plan = saas.plans.find(({ key }) => key === tier.id && tier.monthlyCents > 0) ?? saas.plans.find(({ pricing }) => pricing.length > 0)!
  const [, searches, dedicated] = plan.pricing as Array<{ key: string, meter: string }>
  // Searches are sold in blocks, so whole blocks are sent.
  const blocks = tier.overageCentsPer100k > 0 ? Number(period.overage_cents) / tier.overageCentsPer100k : 0
  return [
    { meter: searches!.meter, priceKey: searches!.key, units: blocks * SEARCHES_PER_BLOCK, description: `Searches past the plan's allowance in ${month}` },
    { meter: dedicated!.meter, priceKey: dedicated!.key, units: Number(period.dedicated_cents), description: `Dedicated clusters in ${month}` },
  ].filter(usage => usage.units > 0)
}

/** How Stripe can still charge for usage of the period that ended at `untilMs`. */
async function pathFor(subscriptionId: unknown, untilMs: number): Promise<Path> {
  if (!subscriptionId)
    return 'own invoice'
  const live = await stripe.subscriptions.retrieve(String(subscriptionId))
  // One that ends with this period has no next invoice.
  if (!keepsPlan(live.status) || isEnding(live))
    return 'own invoice'
  const until = untilMs / 1000
  // Stripe has not turned the month yet, which takes it a moment.
  if ((licensedItem(live)?.current_period_start ?? 0) < until)
    return 'meter'
  const drafts = await stripe.invoices.list({ subscription: live.id, status: 'draft', limit: 10 })
  const open = drafts.data.some(invoice => invoice.period_end === until && (invoice.automatically_finalizes_at ?? 0) * 1000 > Date.now() + DRAFT_MARGIN_MS)
  return open ? 'meter' : 'next invoice'
}

async function reportPeriod(period: Row): Promise<void> {
  const customer = String(period.stripe_customer_id)
  // `period_end` is its last whole second.
  const sliceEnd = parseSqlDateTime(period.period_end)!
  const path = await pathFor(period.stripe_subscription_id, sliceEnd.getTime() + 1000)

  for (const { meter, priceKey, units, description } of usageOf(period)) {
    // Remembered under this key, so a run that was cut short sends nothing twice.
    const slice = { customer, meter, limit: 0, usedBefore: 0, usedThrough: units, slice: String(period.period_start), ledgerKey: `${customer}:${String(period.period_start)}`, sliceEnd }
    if (path === 'meter')
      await reportOverageSlice(slice)
    else
      await invoiceOverageSlice(slice, { price: priceKey, sliceStart: parseSqlDateTime(period.period_start)!, description })
  }
  if (path === 'own invoice')
    await invoicePendingOverage(customer, { description: `${config.app.name} usage in ${String(period.period_start).slice(0, 7)}` })
  run('UPDATE billing_periods SET usage_reported_at = ? WHERE id = ?', [new Date().toISOString(), period.id])
}

/** Send every closed period with usage that Stripe has not been told about. */
export async function reportUsageToStripe(): Promise<{ reported: number, failed: number }> {
  const result = { reported: 0, failed: 0 }
  if (!billingReady())
    return result
  const periods = run(`SELECT p.*, b.stripe_subscription_id FROM billing_periods p LEFT JOIN team_billings b ON b.team_id = p.team_id
    WHERE p.usage_reported_at IS NULL AND p.stripe_customer_id IS NOT NULL AND (p.overage_cents > 0 OR p.dedicated_cents > 0) ORDER BY p.id`)
  for (const period of periods) {
    try {
      await reportPeriod(period)
      result.reported++
    }
    catch (error) {
      result.failed++
      log.error(`[billing] could not send the usage of period ${String(period.id)} to Stripe: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  return result
}
