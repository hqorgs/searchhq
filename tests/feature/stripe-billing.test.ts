import type { Person } from '../fixtures/accounts'
import { afterAll, beforeAll, beforeEach, describe, expect, it, setSystemTime, spyOn } from 'bun:test'
import { createHmac } from 'node:crypto'
import { config } from '@stacksjs/config'
import { stripe } from '@stacksjs/payments'
import { resetRateLimiters } from '@stacksjs/router'
import { actingAs, featureTest } from '@stacksjs/testing'
import { refreshDatabase } from '@stacksjs/testing/database'
import { calculateInvoicePreview, closeEndedPeriods, ensureTeamBilling, getTierSpec, recordSearchUsage } from '../../app/Billing/billing'
import { run } from '../../app/Billing/sql'
import { syncSubscription } from '../../app/Billing/stripe'
import { reportUsageToStripe } from '../../app/Billing/usage-report'
import { clearOpsAlerts, listRecentOpsAlerts } from '../../app/Support/opsAlerts'
import { configurePoolRuntime, resetMemoryPool } from '../../app/Support/zigSearchPool'
import { owner, person, Team, TeamMember } from '../fixtures/accounts'

/**
 * Buying, changing and ending a plan: who may, what Stripe is asked for, and
 * what its reports change. Stripe is a stand-in that keeps one subscription.
 */
const SECRET = 'whsec_only_for_this_test'
/** Exactly half of December is left. */
const MID_MONTH = new Date('2026-12-16T12:00:00.000Z')
const NEW_YEAR = Date.UTC(2027, 0, 1) / 1000
const starter = getTierSpec('starter')
const growth = getTierSpec('growth')

const pool = config.searchhq.pool as { paidTiersEnabled: boolean }
const stripeConfig = config.payment.stripe as { webhookSecret?: string }
const before = { secret: stripeConfig.webhookSecret, paidTiers: pool.paidTiersEnabled }

let user: Person
let teamId: number
/** The subscriptions Stripe has, by id. */
let held: Record<string, any>
let drafts: any[]
/** Every write Stripe was asked for, in order. */
let asked: Array<{ what: string, params: any }>
let decline: boolean

const calls = (what: string) => asked.filter(call => call.what === what).map(call => call.params)
const price = (key: string) => ({ id: `price_${key}`, lookup_key: key, currency: 'usd', product: 'prod_1', unit_amount_decimal: key.endsWith('overage_searches') ? '0.0015' : '1', recurring: { usage_type: key.endsWith('monthly') ? 'licensed' : 'metered', meter: key.endsWith('monthly') ? null : `mtr_${key.split('_').pop()}` } })
const pricesOf = (tier: string) => [`searchhq_${tier}_monthly`, `searchhq_${tier}_overage_searches`, `searchhq_${tier}_dedicated_usage`].map(price)

function subscription(tier: string, over: Record<string, unknown> = {}): any {
  const id = String(over.id ?? `sub_${teamId}`)
  return {
    id,
    status: 'active',
    customer: `cus_${teamId}`,
    start_date: Math.floor(Date.now() / 1000),
    cancel_at_period_end: false,
    cancel_at: null,
    schedule: null,
    pending_update: null,
    metadata: { app: 'searchhq', owner_type: 'team', owner_id: String(teamId) },
    items: { data: pricesOf(tier).map((itemPrice, at) => ({ id: `si_${at}`, quantity: 1, price: itemPrice, current_period_start: Math.floor(Date.now() / 1000), current_period_end: NEW_YEAR })) },
    ...over,
  }
}

const listOf = (data: any[]) => ({ data, async* [Symbol.asyncIterator]() { yield* data } })

/** Have Stripe answer with `answer`, noting what it was asked. */
function stub(api: object, method: string, answer: (...args: any[]) => unknown, what?: string): void {
  spyOn(api as any, method).mockImplementation(((...args: any[]) => {
    if (what)
      asked.push({ what, params: typeof args[0] === 'string' ? args[1] ?? args[0] : args[0] })
    return answer(...args)
  }) as never)
}

beforeAll(async () => {
  setSystemTime(MID_MONTH)
  stripeConfig.webhookSecret = SECRET
  pool.paidTiersEnabled = true
  resetMemoryPool()
  configurePoolRuntime(null)

  stub(stripe.prices, 'list', async ({ lookup_keys: keys }) => ({ data: [price(keys[0])] }))
  stub(stripe.customers, 'create', async () => ({ id: `cus_${teamId}` }), 'customer')
  stub(stripe.checkout.sessions, 'list', () => listOf(calls('checkout').length > calls('expire').length ? [{ id: 'cs_open' }] : []))
  stub(stripe.checkout.sessions, 'expire', async () => ({}), 'expire')
  stub(stripe.checkout.sessions, 'create', async () => ({ id: 'cs_1', url: 'https://checkout.stripe.test/cs_1' }), 'checkout')
  stub(stripe.billingPortal.configurations, 'list', () => listOf([]))
  stub(stripe.billingPortal.sessions, 'create', async () => ({ url: 'https://billing.stripe.test/p' }), 'portal')
  stub(stripe.subscriptions, 'list', async ({ customer }) => ({ data: Object.values(held).filter(live => live.customer === customer && live.status !== 'canceled') }))
  stub(stripe.subscriptions, 'retrieve', async (id) => {
    if (!held[id])
      throw new Error(`No such subscription: ${id}`)
    return structuredClone(held[id])
  })
  stub(stripe.subscriptions, 'update', async (id, params) => {
    const live = held[id]
    if (params.items && decline)
      return { ...live, pending_update: { expires_at: 1 }, latest_invoice: { hosted_invoice_url: 'https://invoice.stripe.test/in_1' } }
    if (params.items)
      live.items = subscription(String(params.items[0].price).split('_')[2]!).items
    if ('cancel_at_period_end' in params)
      live.cancel_at_period_end = params.cancel_at_period_end
    if (params.cancel_at === '')
      live.cancel_at = null
    return live
  }, 'update')
  stub(stripe.subscriptionSchedules, 'create', async ({ from_subscription: id }) => ({ id: `sched_${id}`, phases: [{ start_date: MID_MONTH.getTime() / 1000 - 10, end_date: NEW_YEAR, items: held[id].items.data }] }))
  stub(stripe.subscriptionSchedules, 'update', async (id, params) => {
    const named = (item: any) => ({ price: price(String(item.price).replace('price_', '')) })
    held[String(id).replace('sched_', '')].schedule = { id, phases: params.phases.map((phase: any) => ({ ...phase, items: phase.items.map(named) })) }
  }, 'schedule')
  stub(stripe.subscriptionSchedules, 'release', async (id) => {
    held[String(id).replace('sched_', '')].schedule = null
  }, 'release')
  stub(stripe.billing.meterEvents, 'create', async () => ({}), 'meter')
  stub(stripe.invoices, 'list', async () => ({ data: drafts }))
  stub(stripe.invoices, 'create', async () => ({ id: 'in_own' }), 'invoice')
  stub(stripe.invoiceItems, 'create', async () => ({ id: `ii_${calls('item').length}` }), 'item')
  stub(stripe.invoiceItems, 'list', () => listOf(calls('item').map((item, at) => ({ id: `ii_${at}`, metadata: item.metadata }))))
  await refreshDatabase()
}, 60_000)

afterAll(() => {
  setSystemTime()
  stripeConfig.webhookSecret = before.secret
  pool.paidTiersEnabled = before.paidTiers
})

beforeEach(async () => {
  setSystemTime(MID_MONTH)
  resetRateLimiters()
  clearOpsAlerts()
  held = {}
  drafts = []
  asked = []
  decline = false
  const made = await owner('Stripe')
  user = made.user
  teamId = made.teamId
})

/** Stripe reports a subscription, signed the way Stripe signs. */
async function report(id = `sub_${teamId}`, type = 'customer.subscription.updated', secret = SECRET): Promise<number> {
  const object = type.startsWith('invoice.')
    ? { id: 'in_1', parent: { subscription_details: { subscription: id } } }
    : type.startsWith('checkout.') ? { id: 'cs_1', mode: 'subscription', subscription: id } : { id }
  const event = { id: `evt_${crypto.randomUUID()}`, object: 'event', type, data: { object } }
  const at = Math.floor(Date.now() / 1000)
  const signature = `t=${at},v1=${createHmac('sha256', secret).update(`${at}.${JSON.stringify(event)}`).digest('hex')}`
  return (await featureTest().withHeaders({ 'stripe-signature': signature }).post('/api/webhooks/stripe', event)).status
}

const post = async (path: string, body: object = {}, as = user) => {
  const res = await actingAs(as).post(`/api/billing/${path}`, body as Record<string, unknown>)
  const answer = await res.json<any>()
  return { status: res.status, data: answer.data, message: String(answer.message ?? answer.error ?? '') }
}
const summary = async () => (await (await actingAs(user).get('/api/billing')).json<any>()).data
const row = async () => (await ensureTeamBilling(teamId))
const planNow = async () => {
  const { planTier, pendingPlanTier } = await row()
  return [planTier, pendingPlanTier ?? null]
}
const changesFiled = () => run('SELECT id FROM activities WHERE team_id = ? AND type = ?', [teamId, 'billing.plan_changed']).length

/** The team bought `tier` just now. */
async function buy(tier: string): Promise<void> {
  held[`sub_${teamId}`] = subscription(tier)
  expect(await report(undefined, 'checkout.session.completed')).toBe(200)
  expect(await report(undefined, 'customer.subscription.created')).toBe(200)
}

describe('buying a plan', () => {
  it('sends the team to Stripe, billed from the 1st, with the usage prices of the plan', async () => {
    const { status, data } = await post('checkout', { plan: 'starter' })
    expect(status).toBe(200)
    expect(data.url).toBe('https://checkout.stripe.test/cs_1')
    const [checkout] = calls('checkout')
    expect(checkout.customer).toBe(`cus_${teamId}`)
    expect(checkout.line_items).toEqual([{ price: 'price_searchhq_starter_monthly', quantity: 1 }, { price: 'price_searchhq_starter_overage_searches' }, { price: 'price_searchhq_starter_dedicated_usage' }])
    expect(checkout.subscription_data).toEqual({
      metadata: { app: 'searchhq', owner_type: 'team', owner_id: String(teamId) },
      billing_cycle_anchor_config: { day_of_month: 1, hour: 0, minute: 0, second: 0 },
    })
    // Coming back from the checkout page is not a payment.
    expect(await planNow()).toEqual(['free', null])
  })

  it('makes one customer, and closes a checkout left open in another tab', async () => {
    await post('checkout', { plan: 'starter' })
    await post('checkout', { plan: 'growth' })
    expect(calls('customer').length).toBe(1)
    expect(calls('expire').length).toBe(1)
  })

  it('is for owners and billing members, and for plans with a price', async () => {
    for (const [role, status] of [['admin', 403], ['member', 403], ['billing', 200]] as const) {
      const member = await person(`${role} of Stripe`)
      await TeamMember.create({ team_id: teamId, user_id: member.id, role, status: 'active' })
      expect((await post('checkout', { plan: 'starter' }, member)).status, role).toBe(status)
      expect((await post('portal', {}, member)).status, role).toBe(status)
    }
    expect((await post('checkout', { plan: 'free' })).status).toBe(422)
    expect((await post('checkout', { plan: 'toString' })).status).toBe(422)
  })

  it('stays closed until paid plans are opened and payments are set up', async () => {
    pool.paidTiersEnabled = false
    expect((await post('checkout', { plan: 'starter' })).status).toBe(409)
    pool.paidTiersEnabled = true
    stripeConfig.webhookSecret = ''
    expect((await summary()).checkoutReady).toBe(false)
    expect((await post('checkout', { plan: 'starter' })).status).toBe(503)
    stripeConfig.webhookSecret = SECRET
    expect(asked).toEqual([])
  })

  it('gives the plan once Stripe reports it, for the part of the month that is left', async () => {
    await buy('starter')
    expect(await planNow()).toEqual(['starter', null])
    const { upcomingInvoice, subscribed, paymentFailed } = await summary()
    expect([subscribed, paymentFailed]).toEqual([true, false])
    expect(upcomingInvoice.totalCents).toBe(starter.monthlyCents / 2)
    expect(upcomingInvoice.lineItems[0].description).toContain('part of the month')

    // The next month costs the whole price.
    setSystemTime(new Date('2027-01-02T00:00:00.000Z'))
    expect((await calculateInvoicePreview(await row(), teamId)).totalCents).toBe(starter.monthlyCents)
  })

  it('does nothing twice when Stripe reports the same thing twice, or at once', async () => {
    held[`sub_${teamId}`] = subscription('starter')
    expect(await Promise.all([report(), report(undefined, 'invoice.paid'), report(undefined, 'customer.subscription.created'), report()])).toEqual([200, 200, 200, 200])
    const once = JSON.stringify(await row())
    expect(await report()).toBe(200)
    expect(JSON.stringify(await row())).toBe(once)
    expect(changesFiled()).toBe(1)
  })

  it('will not sell a second subscription, even before the first was reported', async () => {
    await post('checkout', { plan: 'starter' })
    held[`sub_${teamId}`] = subscription('starter')
    asked = []
    expect((await post('checkout', { plan: 'starter' })).status).toBe(409)
    expect(calls('checkout')).toEqual([])
    // It looked, so the plan is there now.
    expect(await planNow()).toEqual(['starter', null])
    expect((await post('checkout', { plan: 'growth' })).status).toBe(409)
  })
})

describe('a team that pays', () => {
  beforeEach(() => buy('starter'))

  it('moves up at once, and pays the difference for the rest of the month', async () => {
    const { status, data } = await post('plan', { plan: 'growth' })
    expect([status, data.plan.id, data.payUrl]).toEqual([200, 'growth', null])
    expect(calls('update')[0]).toMatchObject({ proration_behavior: 'always_invoice', payment_behavior: 'pending_if_incomplete', items: [{ id: 'si_0', price: 'price_searchhq_growth_monthly' }, { id: 'si_1' }, { id: 'si_2' }] })
    expect(data.upcomingInvoice.totalCents).toBe(starter.monthlyCents / 2 + (growth.monthlyCents - starter.monthlyCents) / 2)
    // Stripe reports it as well.
    await report()
    expect(await planNow()).toEqual(['growth', null])
    expect(changesFiled()).toBe(2)
  })

  it('keeps its plan when the card is declined for a larger one, and gets the page to pay on', async () => {
    decline = true
    const { status, data } = await post('plan', { plan: 'growth' })
    expect([status, data.plan.id, data.payUrl]).toEqual([200, 'starter', 'https://invoice.stripe.test/in_1'])
    expect(await planNow()).toEqual(['starter', null])
  })

  it('cancels for the end of the month, and can take it back', async () => {
    expect((await post('plan', { plan: 'free' })).data.nextPlan.id).toBe('free')
    expect(calls('update')).toEqual([{ cancel_at_period_end: true }])
    expect(await planNow()).toEqual(['starter', 'free'])
    expect((await post('plan', { plan: 'starter' })).data.nextPlan).toBeNull()
    expect(held[`sub_${teamId}`].cancel_at_period_end).toBe(false)

    // The billing portal sets a date where we set the flag.
    held[`sub_${teamId}`].cancel_at = NEW_YEAR
    await report()
    expect(await planNow()).toEqual(['starter', 'free'])
    await post('plan', { plan: 'starter' })
    expect(held[`sub_${teamId}`].cancel_at).toBeNull()
    expect(await planNow()).toEqual(['starter', null])
  })

  it('moves down with the next month, or not after all', async () => {
    await post('plan', { plan: 'growth' })
    expect((await post('plan', { plan: 'starter' })).data).toMatchObject({ plan: { id: 'growth' }, nextPlan: { id: 'starter' } })
    expect(calls('schedule')[0].phases[1]).toMatchObject({ start_date: NEW_YEAR, items: [{ price: 'price_searchhq_starter_monthly', quantity: 1 }, {}, {}] })
    await report()
    expect(await planNow()).toEqual(['growth', 'starter'])

    await post('plan', { plan: 'growth' })
    expect(held[`sub_${teamId}`].schedule).toBeNull()
    expect(await planNow()).toEqual(['growth', null])

    // The month turns at Stripe first: the period still closes as Growth.
    await post('plan', { plan: 'starter' })
    setSystemTime(new Date('2027-01-01T00:00:30.000Z'))
    held[`sub_${teamId}`] = subscription('starter')
    await report()
    expect(await planNow()).toEqual(['starter', null])
    expect(run('SELECT plan_tier FROM billing_periods WHERE team_id = ?', [teamId])).toEqual([{ plan_tier: 'growth' }])
  })

  it('can still move down and cancel while paid plans are closed, but not up', async () => {
    pool.paidTiersEnabled = false
    try {
      expect((await post('plan', { plan: 'growth' })).status).toBe(409)
      expect((await post('plan', { plan: 'free' })).status).toBe(200)
    }
    finally {
      pool.paidTiersEnabled = true
    }
  })

  it('keeps its plan while a failed payment is retried, and loses it when Stripe gives up', async () => {
    held[`sub_${teamId}`].status = 'past_due'
    expect(await report(undefined, 'invoice.payment_failed')).toBe(200)
    expect(await planNow()).toEqual(['starter', null])
    expect((await summary()).paymentFailed).toBe(true)
    expect((await post('plan', { plan: 'growth' })).message).toContain('payment failed')
    expect((await post('checkout', { plan: 'growth' })).status).toBe(409)

    held[`sub_${teamId}`].status = 'canceled'
    await report(undefined, 'customer.subscription.deleted')
    expect(await planNow()).toEqual(['starter', 'free'])
    expect(await summary()).toMatchObject({ subscribed: false, paymentFailed: false, stripeConnected: true })
    setSystemTime(new Date('2027-01-02T00:00:00.000Z'))
    expect(await planNow()).toEqual(['free', null])
    // And can buy again, as the same customer.
    await post('checkout', { plan: 'starter' })
    expect(calls('checkout')[0].customer).toBe(`cus_${teamId}`)
    expect(calls('customer')).toEqual([])
  })

  it('opens its own billing page', async () => {
    expect((await post('portal')).data.url).toBe('https://billing.stripe.test/p')
    expect(calls('portal')[0].customer).toBe(`cus_${teamId}`)
    const stranger = await owner('Stranger')
    expect((await post('portal', {}, stranger.user)).status).toBe(409)
  })

  it('says so when Stripe cannot be reached, and tells nobody its ids', async () => {
    delete held[`sub_${teamId}`]
    const { status, message } = await post('plan', { plan: 'free' })
    expect(status).toBe(502)
    expect(message).not.toContain('sub_')
    expect(JSON.stringify(await summary())).not.toMatch(/cus_|sub_/)
  })

  it('cannot be deleted while it pays', async () => {
    const other = await owner('Second')
    await TeamMember.create({ team_id: other.teamId, user_id: user.id, role: 'member', status: 'active' })
    // Even on Free here: Stripe would go on charging.
    await (await row()).update({ planTier: 'free' })
    const res = await actingAs(user).delete(`/api/teams/${teamId}`, { name: 'Stripe Co', password: 'correct horse battery staple' })
    expect(res.status).toBe(409)
    expect(await res.text()).toContain('paid plan')
    expect(run('SELECT id FROM teams WHERE id = ?', [teamId]).length).toBe(1)
  })
})

describe('reports from Stripe', () => {
  it('are refused unless Stripe signed them', async () => {
    held[`sub_${teamId}`] = subscription('starter')
    expect(await report(undefined, undefined, 'whsec_somebody_else')).toBe(400)
    expect((await featureTest().post('/api/webhooks/stripe', {})).status).toBe(400)
    expect(await planNow()).toEqual(['free', null])
  })

  it('about another app on the account, an unfinished payment or another event change nothing', async () => {
    held[`sub_${teamId}`] = subscription('starter', { metadata: { app: 'commshq', owner_type: 'team', owner_id: String(teamId) } })
    expect(await report()).toBe(200)
    held[`sub_${teamId}`] = subscription('starter', { status: 'incomplete' })
    expect(await report()).toBe(200)
    expect(await report('cus_1', 'customer.updated')).toBe(200)
    expect(await planNow()).toEqual(['free', null])
  })

  it('are answered as failed when they could not be handled, so Stripe sends them again', async () => {
    expect(await report('sub_unknown')).toBeGreaterThanOrEqual(500)
  })

  it('about an ended subscription leave the new one alone', async () => {
    await buy('starter')
    held.sub_old = subscription('growth', { id: 'sub_old', status: 'canceled' })
    expect(await report('sub_old', 'customer.subscription.deleted')).toBe(200)
    expect(await planNow()).toEqual(['starter', null])
  })

  it('tell the operators, once, of a second subscription and of one for a deleted team', async () => {
    await buy('starter')
    held.sub_second = subscription('growth', { id: 'sub_second' })
    await report('sub_second')
    await report('sub_second')
    expect(await planNow()).toEqual(['starter', null])

    const gone = await Team.create({ name: 'Gone' })
    run('DELETE FROM teams WHERE id = ?', [gone.id])
    held.sub_gone = subscription('starter', { id: 'sub_gone', metadata: { app: 'searchhq', owner_type: 'team', owner_id: String(gone.id) } })
    await report('sub_gone')
    await report('sub_gone')
    expect(listRecentOpsAlerts().map(alert => alert.subject).sort()).toEqual(['A deleted team is paying for a plan', `Team ${teamId} is paying for two subscriptions`].sort())
  })
})

describe('usage past the plan', () => {
  /** December ends with 150,000 searches past the allowance and $7.20 of clusters. */
  async function endDecember(): Promise<void> {
    await recordSearchUsage(teamId, starter.includedSearches + 150_000)
    run(`INSERT INTO cluster_usage_segments (team_id, cluster_id, size, nodes, rate_cents, started_at, ended_at, running_since) VALUES (?, ?, 's-2vcpu-4gb', 1, 10, ?, ?, ?)`, [teamId, null, '2026-12-17T00:00:00.000Z', '2026-12-20T00:00:00.000Z', '2026-12-17T00:00:00.000Z'])
    setSystemTime(new Date('2027-01-01T00:05:00.000Z'))
    expect((await closeEndedPeriods()).failed).toBe(0)
  }
  /** Stripe has turned the month too, and its invoice for December is a draft. */
  function turned(finalizesAt: string): void {
    for (const item of held[`sub_${teamId}`].items.data)
      item.current_period_start = NEW_YEAR
    drafts = [{ id: 'in_1', period_end: NEW_YEAR, automatically_finalizes_at: Date.parse(finalizesAt) / 1000 }]
  }
  const sent = (what: string, units: (params: any) => unknown) => calls(what).map(units)

  beforeEach(async () => {
    run('UPDATE billing_periods SET usage_reported_at = ? WHERE usage_reported_at IS NULL', ['before'])
    await buy('starter')
    asked = []
  })

  it('is sent to the meters once, in December, as much as the period says', async () => {
    await endDecember()
    turned('2027-01-01T01:00:00.000Z')
    expect(await reportUsageToStripe()).toEqual({ reported: 1, failed: 0 })
    expect(sent('meter', ({ event_name: name, payload, timestamp }) => [name, payload, new Date(timestamp * 1000).toISOString()])).toEqual([
      ['searchhq_searches', { stripe_customer_id: `cus_${teamId}`, value: '200000' }, '2026-12-31T23:59:59.000Z'],
      ['searchhq_dedicated_cents', { stripe_customer_id: `cus_${teamId}`, value: '720' }, '2026-12-31T23:59:59.000Z'],
    ])
    // Two blocks at the metered price are what the period lists.
    expect(200_000 * Number(price('searchhq_starter_overage_searches').unit_amount_decimal)).toBe(2 * starter.overageCentsPer100k)
    expect(run('SELECT overage_cents, dedicated_cents FROM billing_periods WHERE team_id = ?', [teamId])).toEqual([{ overage_cents: 300, dedicated_cents: 720 }])
    expect(await reportUsageToStripe()).toEqual({ reported: 0, failed: 0 })
    expect(calls('meter').length).toBe(2)
  })

  it('is sent once when a run is cut short', async () => {
    await endDecember()
    let broken = true
    stub(stripe.billing.meterEvents, 'create', async ({ event_name: name }) => {
      if (broken && name === 'searchhq_dedicated_cents')
        throw new Error('timeout')
      return {}
    }, 'meter')
    expect(await reportUsageToStripe()).toEqual({ reported: 0, failed: 1 })
    broken = false
    expect(await reportUsageToStripe()).toEqual({ reported: 1, failed: 0 })
    expect(sent('meter', params => params.event_name)).toEqual(['searchhq_searches', 'searchhq_dedicated_cents', 'searchhq_dedicated_cents'])
    // The one Stripe may have heard twice carries one name.
    expect(new Set(calls('meter').slice(1).map(params => params.identifier)).size).toBe(1)
  })

  it('goes on the next invoice when December\'s is no longer a draft', async () => {
    await endDecember()
    turned('2027-01-01T00:06:00.000Z')
    expect(await reportUsageToStripe()).toEqual({ reported: 1, failed: 0 })
    expect(calls('meter')).toEqual([])
    expect(sent('item', ({ quantity, price_data: { unit_amount_decimal: unit } }) => quantity * Number(unit))).toEqual([300, 720])
    expect(calls('invoice')).toEqual([])
  })

  it('goes on an invoice of its own when the subscription ended with the month', async () => {
    await post('plan', { plan: 'free' })
    await endDecember()
    held[`sub_${teamId}`].status = 'canceled'
    await report(undefined, 'customer.subscription.deleted')
    expect(await reportUsageToStripe()).toEqual({ reported: 1, failed: 0 })
    expect(calls('item').length).toBe(2)
    expect(calls('invoice')).toMatchObject([{ customer: `cus_${teamId}`, auto_advance: true }])
    expect(await planNow()).toEqual(['free', null])
  })

  it('is not sent for a month with none, or for a team that never bought', async () => {
    setSystemTime(new Date('2027-01-01T00:05:00.000Z'))
    await closeEndedPeriods()
    expect(await reportUsageToStripe()).toEqual({ reported: 0, failed: 0 })
    expect(asked).toEqual([])
  })
})

it('reads the subscription again rather than trusting what a caller says', async () => {
  held[`sub_${teamId}`] = subscription('growth')
  await syncSubscription(`sub_${teamId}`)
  expect(await planNow()).toEqual(['growth', null])
})
