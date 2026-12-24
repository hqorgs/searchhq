import { describe, expect, it } from 'bun:test'
import { invoiceCsv, invoiceCsvHref } from '../../resources/functions/invoiceCsv'

describe('a past invoice as CSV', () => {
  const invoice = {
    id: 'inv-1',
    periodStart: '2026-11-01T00:00:00.000Z',
    periodEnd: '2026-11-30T23:59:59.000Z',
    planTier: 'starter',
    totalCents: 3150,
    lineItems: [
      { description: 'Pool Starter, monthly', quantity: 1, unit: 'month', unitCents: 2900, amountCents: 2900 },
      { description: 'Node "a"', quantity: 100, unit: 'hour', unitCents: 2.5, amountCents: 250 },
    ],
  }

  it('has a row for each item and the total', () => {
    expect(invoiceCsv(invoice).split('\r\n')).toEqual([
      'Invoice,From (UTC),To (UTC),Plan,Item,Quantity,Unit,Unit price (USD),Amount (USD)',
      'inv-1,2026-11-01,2026-11-30,starter,"Pool Starter, monthly",1,month,29.00,29.00',
      'inv-1,2026-11-01,2026-11-30,starter,"Node ""a""",100,hour,0.025000,2.50',
      'inv-1,2026-11-01,2026-11-30,starter,Total,,,,31.50',
      '',
    ])
  })

  it('is a link that holds the whole file', async () => {
    expect(await (await fetch(invoiceCsvHref(invoice))).text()).toBe(invoiceCsv(invoice))
  })
})
