import { defineModel } from '@stacksjs/orm'
import { schema } from '@stacksjs/validation/runtime'

/**
 * Team billing profile: pool tier, metered search & dedicated cluster usage,
 * overage calculation, spend cap and Stripe identifiers.
 */
export default defineModel({
  name: 'TeamBilling',
  table: 'team_billings',
  primaryKey: 'id',
  autoIncrement: true,
  belongsTo: ['Team'],

  traits: {
    useUuid: true,
    useTimestamps: true,
  },

  indexes: [
    { name: 'team_billings_team_unique', columns: ['team_id'], unique: true },
  ],

  attributes: {
    planTier: { required: true, fillable: true, default: 'free', validation: { rule: schema.string().min(1).max(32) } },
    // A cheaper plan the team chose; it starts with the next period.
    pendingPlanTier: { required: false, nullable: true, fillable: true, validation: { rule: schema.string().max(32).optional() } },
    spendCapCents: { required: false, fillable: true, validation: { rule: schema.number().min(0) } },
    monthlySearches: { required: true, fillable: true, default: 0, validation: { rule: schema.number().min(0) } },
    // Unused since usage segments bill clusters. The release before this one
    // still writes it, so its column can only go in a later one.
    dedicatedHours: { required: true, fillable: true, default: 0, validation: { rule: schema.number().min(0) } },
    overageCents: { required: true, fillable: true, default: 0, validation: { rule: schema.number().min(0) } },
    stripeCustomerId: { required: false, fillable: true, validation: { rule: schema.string().max(128) } },
    stripeSubscriptionId: { required: false, fillable: true, validation: { rule: schema.string().max(128) } },
    // The subscription as Stripe last had it: active, past_due and so on. Null without one.
    stripeStatus: { required: false, nullable: true, fillable: true, validation: { rule: schema.string().max(32).optional() } },
    // What this period's plan comes to when it started or grew partway through. Null for a whole month of it.
    planFeeCents: { required: false, nullable: true, fillable: true, validation: { rule: schema.number().min(0).optional() } },
    billingEmail: { required: false, fillable: true, validation: { rule: schema.string().max(255) } },
    // Who invoices are made out to. Empty until somebody fills it in.
    companyName: { required: false, fillable: true, validation: { rule: schema.string().max(200) } },
    companyAddress: { required: false, fillable: true, validation: { rule: schema.string().max(500) } },
    taxId: { required: false, fillable: true, validation: { rule: schema.string().max(32) } },
    capAlertSentAt: { required: false, fillable: true, validation: { rule: schema.string().max(64) } },
    // The highest share of a limit (80 or 100 percent) the team was told about this period.
    usageNoticePercent: { required: true, fillable: true, default: 0, validation: { rule: schema.number().min(0) } },
    periodStart: { required: true, fillable: true, validation: { rule: schema.string().max(64) } },
    periodEnd: { required: true, fillable: true, validation: { rule: schema.string().max(64) } },
  },
} as const)
