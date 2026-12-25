import { defineModel } from '@stacksjs/orm'
import { schema } from '@stacksjs/validation/runtime'

/**
 * A closed billing period: what a team's usage came to when its month rolled
 * over. Written once per team and period (the unique index makes a second
 * rollover a no-op) and listed by `GET /api/billing/invoices`.
 */
export default defineModel({
  name: 'BillingPeriod',
  table: 'billing_periods',
  primaryKey: 'id',
  autoIncrement: true,
  belongsTo: ['Team'],

  traits: {
    useTimestamps: true,
  },

  indexes: [
    { name: 'billing_periods_team_period_unique', columns: ['team_id', 'period_start'], unique: true },
  ],

  attributes: {
    periodStart: { required: true, fillable: true, validation: { rule: schema.string().max(64) } },
    periodEnd: { required: true, fillable: true, validation: { rule: schema.string().max(64) } },
    planTier: { required: true, fillable: true, validation: { rule: schema.string().max(32) } },
    searches: { required: true, fillable: true, default: 0, validation: { rule: schema.number().min(0) } },
    overageCents: { required: true, fillable: true, default: 0, validation: { rule: schema.number().min(0) } },
    dedicatedCents: { required: true, fillable: true, default: 0, validation: { rule: schema.number().min(0) } },
    totalCents: { required: true, fillable: true, default: 0, validation: { rule: schema.number().min(0) } },
    // The invoice's line items, as JSON.
    lineItems: { required: true, fillable: true, validation: { rule: schema.string() } },
    // Who pays for it at Stripe. Kept here because the team can be deleted before its last bill is sent.
    stripeCustomerId: { required: false, nullable: true, fillable: true, validation: { rule: schema.string().max(128).optional() } },
    // When its usage was sent to Stripe (app/Billing/usage-report.ts).
    usageReportedAt: { required: false, nullable: true, fillable: true, validation: { rule: schema.string().max(64).optional() } },
    // Who it was made out to when it closed, as JSON. Emptied when the team is deleted.
    billedTo: { required: false, fillable: true, validation: { rule: schema.string().max(2000) } },
  },
} as const)
