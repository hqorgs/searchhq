import { Action } from '@stacksjs/actions/runtime'
import { HttpError } from '@stacksjs/error-handling'
import { constructEvent, SUBSCRIPTION_SYNC_EVENTS, subscriptionIdOfEvent } from '@stacksjs/payments'
import { response } from '@stacksjs/router'
import { billingReady, stripeWebhookSecret, syncSubscription } from '../../Billing/stripe'

/**
 * What Stripe reports about the plans teams buy.
 *
 * An event only says which subscription to read again, so the same one twice
 * does nothing twice. A failure is answered as one, and Stripe sends it again.
 */
export default new Action({
  name: 'StripeWebhookAction',
  description: 'Keep each team\'s plan in step with its Stripe subscription',
  method: 'POST',

  async handle(request) {
    const signature = request.headers.get('stripe-signature')
    if (!signature)
      throw new HttpError(400, 'This address takes events signed by Stripe.')
    if (!billingReady())
      throw new HttpError(503, 'Payments are not set up on this server.')
    // The signature is over the bytes Stripe sent, which parsing would lose.
    const source = request as unknown as Request
    const raw = await (source.bodyUsed ? source.clone() : source).text()
    const event = await constructEvent(raw, signature, stripeWebhookSecret()).catch(() => null)
    if (!event)
      throw new HttpError(400, 'The signature is not Stripe\'s.')

    const subscription = SUBSCRIPTION_SYNC_EVENTS.includes(event.type) ? subscriptionIdOfEvent(event) : null
    if (subscription)
      await syncSubscription(subscription)
    return response.json({ received: true })
  },
})
