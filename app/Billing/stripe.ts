import type { Stripe } from '@stacksjs/payments'
import type { BillingRow } from '../Support/rows'
import type { PoolTierId } from '../Support/zigSearchPool'
import { cache } from '@stacksjs/cache'
import { config } from '@stacksjs/config'
import { HttpError } from '@stacksjs/error-handling'
import { log } from '@stacksjs/logging'
import { changePlan, FINAL_SUBSCRIPTION_STATUSES, isStripeConfigured, itemsForPlan, licensedItem, manageBillingPortal, planPrices, stripe } from '@stacksjs/payments'
import TeamBilling from '../Models/TeamBilling'
import { sendOpsAlert } from '../Support/opsAlerts'
import { siteUrl } from '../Support/siteUrl'
import { changeTeamPlan, ensureTeamBilling, getTierSpec } from './billing'
import { run } from './sql'

/**
 * Buying a plan, and what Stripe then says about it.
 *
 * The team is Stripe's customer, not the person who paid, so billing stays
 * with it when they leave. Nothing here believes the browser: a plan starts
 * when Stripe holds a subscription that names the team. The subscription is
 * read from Stripe each time, so events that come twice, late or out of order
 * all end in the same place.
 *
 * A subscription renews at midnight UTC on the 1st, where our own periods
 * turn, so a month here and a month there are the same one. The first month
 * is charged from the day it starts.
 */

/** Several apps are billed from one Stripe account, and each can have a team 7. */
const STRIPE_APP = 'searchhq'

/**
 * Statuses that keep a plan. Stripe retries a renewal that failed for days,
 * and a team's search does not stop over an expired card: Stripe ends the
 * subscription when it gives up.
 */
const KEEPS_PLAN = ['active', 'trialing', 'past_due']

export const keepsPlan = (status: unknown): boolean => KEEPS_PLAN.includes(String(status))

export function stripeWebhookSecret(): string {
  return String(config.payment.stripe?.webhookSecret ?? '').trim()
}

/** Whether payments work here: one that nobody would hear about must not be taken. */
export function billingReady(): boolean {
  return isStripeConfigured() && stripeWebhookSecret() !== ''
}

/** The lookup key of a tier's monthly price (config/saas.ts). */
function priceKey(tierId: string): string {
  return `searchhq_${tierId}_monthly`
}

function tierOfPrice(price: Stripe.Price | string | undefined): PoolTierId | null {
  const key = typeof price === 'object' ? price.lookup_key : null
  return (Object.keys(config.searchhq.pool.tiers) as PoolTierId[]).find(id => priceKey(id) === key) ?? null
}

const monthlyCents = (tierId: string): number => getTierSpec(tierId).monthlyCents

/** Run what talks to Stripe, and say so in our own words when it cannot. */
export async function withStripe<T>(teamId: number, what: string, work: () => Promise<T>): Promise<T> {
  try {
    return await work()
  }
  catch (error) {
    if (error instanceof HttpError)
      throw error
    log.error(`[billing] team ${teamId} could not ${what}: ${error instanceof Error ? error.message : String(error)}`)
    throw new HttpError(502, 'Our payment provider could not be reached or refused this. Reload this page before you try again.')
  }
}

/** One change to a team's subscription at a time: two clicks are one purchase. */
async function teamTurn<T>(teamId: number, work: () => Promise<T>): Promise<T> {
  return await cache.lock(`billing:stripe:${teamId}`, 90).block(30, work)
}

// ---------------------------------------------------------------------------
// Buying
// ---------------------------------------------------------------------------

/** The team's customer at Stripe, made the first time it buys. */
async function teamCustomer(teamId: number, billing: BillingRow, email: string): Promise<string> {
  if (billing.stripeCustomerId)
    return String(billing.stripeCustomerId)
  const [team] = run('SELECT name FROM teams WHERE id = ?', [teamId])
  const customer = await stripe.customers.create({
    name: String(team?.name ?? ''),
    email: billing.billingEmail ? String(billing.billingEmail) : email,
    metadata: { app: STRIPE_APP, owner_type: 'team', owner_id: String(teamId) },
  })
  await billing.update({ stripeCustomerId: customer.id })
  return customer.id
}

/** Stripe's page for starting a paid plan. */
export async function startCheckout({ teamId, tierId, email }: { teamId: number, tierId: string, email: string }): Promise<string> {
  return await teamTurn(teamId, async () => {
    const billing = await ensureTeamBilling(teamId)
    const [prices, customer] = await Promise.all([planPrices(priceKey(tierId)), teamCustomer(teamId, billing, email)])

    // One was paid for and its event is still on the way, or it waits for a payment.
    const [running] = (await stripe.subscriptions.list({ customer, limit: 10 })).data.filter(live => live.status !== 'incomplete')
    if (running) {
      await syncSubscription(running.id)
      throw new HttpError(409, 'Your team already has a subscription. Reload this page to see it.')
    }
    // A page left open in another tab could be paid as well.
    for await (const open of stripe.checkout.sessions.list({ customer, status: 'open', limit: 100 }))
      await stripe.checkout.sessions.expire(open.id)

    const metadata = { app: STRIPE_APP, owner_type: 'team', owner_id: String(teamId) }
    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer,
      line_items: [{ price: prices.licensed.id, quantity: 1 }, ...prices.metered.map(price => ({ price: price.id }))],
      success_url: siteUrl('/dashboard/billing?checkout=done'),
      cancel_url: siteUrl('/dashboard/billing'),
      metadata,
      subscription_data: {
        metadata,
        billing_cycle_anchor_config: { day_of_month: 1, hour: 0, minute: 0, second: 0 },
      },
    })
    if (!session.url)
      throw new Error(`Stripe answered checkout ${session.id} without a page to pay on`)
    return session.url
  })
}

/** Stripe's page for the card, the invoices and cancelling. */
export async function openPortal(customerId: string): Promise<string> {
  return (await manageBillingPortal.createSession(customerId, { returnUrl: siteUrl('/dashboard/billing') })).url
}

// ---------------------------------------------------------------------------
// Changing
// ---------------------------------------------------------------------------

async function retrieve(id: string): Promise<Stripe.Subscription> {
  return await stripe.subscriptions.retrieve(id, { expand: ['schedule.phases.items.price'] })
}

/** Whether it ends instead of renewing. The billing portal sets a date, we set the flag. */
export function isEnding(live: Stripe.Subscription): boolean {
  return live.cancel_at_period_end || Boolean(live.cancel_at)
}

/** Forget a change that waits for the next period. */
async function dropSchedule(live: Stripe.Subscription): Promise<void> {
  if (live.schedule)
    await stripe.subscriptionSchedules.release(typeof live.schedule === 'string' ? live.schedule : live.schedule.id)
}

/** Have it renew, if it was to end. */
async function renew(live: Stripe.Subscription): Promise<void> {
  if (isEnding(live))
    await stripe.subscriptions.update(live.id, live.cancel_at_period_end ? { cancel_at_period_end: false } : { cancel_at: '' })
}

/**
 * Move a team that pays to another tier. A dearer one is charged for the rest
 * of the month and starts now, or answers the page to pay it on when the card
 * is declined or its bank asks for more; until then nothing has changed. A
 * cheaper one, Free included, starts with the next period.
 */
export async function changeSubscription(teamId: number, tierId: string): Promise<{ payUrl: string | null }> {
  return await teamTurn(teamId, async () => {
    const billing = await ensureTeamBilling(teamId)
    const id = String(billing.stripeSubscriptionId)
    const live = await retrieve(id)
    if (!keepsPlan(live.status)) {
      await syncSubscription(id)
      throw new HttpError(409, 'Your subscription has ended or is waiting for a payment. Reload this page to see it.')
    }
    const current = tierOfPrice(licensedItem(live)?.price) ?? String(billing.planTier)
    let payUrl: string | null = null

    if (monthlyCents(tierId) > monthlyCents(current)) {
      const prices = await planPrices(priceKey(tierId))
      await dropSchedule(live)
      const updated = await stripe.subscriptions.update(id, {
        items: itemsForPlan(live.items.data, prices),
        proration_behavior: 'always_invoice',
        payment_behavior: 'pending_if_incomplete',
        expand: ['latest_invoice'],
      })
      if (updated.pending_update)
        payUrl = (updated.latest_invoice as Stripe.Invoice | null)?.hosted_invoice_url ?? null
      if (updated.pending_update && !payUrl)
        throw new Error(`Stripe holds back the change of ${id} without a page to pay on`)
      // Choosing a dearer plan is choosing to stay.
      if (!updated.pending_update)
        await renew(live)
    }
    else {
      await dropSchedule(live)
      if (monthlyCents(tierId) === 0) {
        if (!isEnding(live))
          await stripe.subscriptions.update(id, { cancel_at_period_end: true })
      }
      else {
        await renew(live)
        if (tierId !== current)
          await changePlan(id, priceKey(tierId), { at: 'period_end' })
      }
    }
    await syncSubscription(id)
    return { payUrl }
  })
}

// ---------------------------------------------------------------------------
// What Stripe holds
// ---------------------------------------------------------------------------

/** The tier it has from the next period on: null when that is the one it has now, undefined when its price is none of ours. */
function nextTier(live: Stripe.Subscription): PoolTierId | null | undefined {
  if (isEnding(live))
    return 'free'
  if (!live.schedule || typeof live.schedule === 'string')
    return null
  const next = live.schedule.phases.find(phase => phase.start_date * 1000 > Date.now())
  if (!next)
    return null
  return next.items.map(item => tierOfPrice(item.price as Stripe.Price)).find(tier => tier !== null)
}

/** Tell the operators once: Stripe goes on sending events about the same subscription. */
async function alertOnce(id: string, teamId: number, subject: string, message: string): Promise<void> {
  if (await cache.lock(`billing:alerted:${id}`, 30 * 86_400).get())
    await sendOpsAlert({ severity: 'critical', category: 'billing', teamId, subject, message, details: { subscription: id } })
}

/**
 * The billing row a subscription is for, or null when it changes nothing: it is
 * another app's, a checkout nobody finished, or one the team no longer has.
 */
async function rowOf(live: Stripe.Subscription): Promise<BillingRow | null> {
  const known = await TeamBilling.where('stripe_subscription_id', live.id).first()
  if (known)
    return known
  const { app, owner_type: ownerType, owner_id: ownerId } = live.metadata ?? {}
  if (app !== STRIPE_APP || ownerType !== 'team' || !keepsPlan(live.status))
    return null

  const teamId = Number(ownerId)
  if (!run('SELECT id FROM teams WHERE id = ?', [teamId]).length) {
    await alertOnce(live.id, teamId, 'A deleted team is paying for a plan', 'Stripe has a running subscription for a team that is gone. Cancel it there, and refund what it paid.')
    return null
  }
  const billing = await ensureTeamBilling(teamId)
  const other = billing.stripeSubscriptionId ? await stripe.subscriptions.retrieve(String(billing.stripeSubscriptionId)) : null
  if (other && keepsPlan(other.status)) {
    await alertOnce(live.id, teamId, `Team ${teamId} is paying for two subscriptions`, `Stripe has ${other.id}, which its plan comes from, and ${live.id} as well. Cancel the second there, and refund what it paid.`)
    return null
  }
  return billing
}

/**
 * Give the team of a subscription the plan Stripe says it pays for. Called for
 * every event about it, and after every change made here. One at a time for
 * each subscription, so an older answer is never written after a newer one.
 */
export async function syncSubscription(id: string): Promise<void> {
  await cache.lock(`billing:subscription:${id}`, 120).block(60, async () => {
    const live = await retrieve(id)
    let billing = await rowOf(live)
    if (!billing)
      return
    const teamId = Number(billing.team_id)

    if (!keepsPlan(live.status)) {
      // The plan first: a failure here is sent again, and has to find the row as it was.
      if (String(billing.planTier) !== 'free' && billing.pendingPlanTier !== 'free')
        await changeTeamPlan(teamId, 'free')
      const over = (FINAL_SUBSCRIPTION_STATUSES as readonly string[]).includes(live.status)
      await saveOn(billing, { stripeSubscriptionId: over ? null : id, stripeStatus: over ? null : live.status })
      return
    }

    const isNew = billing.stripeSubscriptionId !== id
    const customer = typeof live.customer === 'string' ? live.customer : live.customer.id
    const tier = tierOfPrice(licensedItem(live)?.price) ?? (isNew ? null : String(billing.planTier) as PoolTierId)
    if (!tier)
      throw new Error(`[billing] ${id} is for a price that is no plan's in config/saas.ts`)
    await saveOn(billing, { stripeCustomerId: customer, stripeSubscriptionId: id, stripeStatus: live.status })

    if (monthlyCents(tier) > monthlyCents(String(billing.planTier)))
      billing = await changeTeamPlan(teamId, tier, { startedAt: isNew ? new Date(live.start_date * 1000) : new Date() })

    const next = nextTier(live)
    if (next === undefined)
      return
    // What is on the row already is left alone. At the turn of a month that
    // matters: the period closes by itself once its last searches are counted.
    const wanted = next ?? tier
    const pending = wanted === String(billing.planTier) ? null : wanted
    if (pending !== (billing.pendingPlanTier ?? null))
      await changeTeamPlan(teamId, wanted)
  })
}

async function saveOn(billing: BillingRow, values: { stripeCustomerId?: string, stripeSubscriptionId: string | null, stripeStatus: string | null }): Promise<void> {
  const row = billing as unknown as Record<string, unknown>
  if (Object.entries(values).some(([key, value]) => (row[key] ?? null) !== value))
    await billing.update(values)
}
