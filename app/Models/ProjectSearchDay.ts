import { defineModel } from '@stacksjs/orm'
import { schema } from '@stacksjs/validation/runtime'

/**
 * How many searches a project's namespace served on one UTC day, through any
 * API or the dashboard. The usage sync adds to it in the transaction that bills
 * the same searches (app/Billing/usage-sync.ts). The engine reports a count and
 * no more, so queries and latency are only known for playground searches
 * (SearchQueryLog).
 */
export default defineModel({
  name: 'ProjectSearchDay',
  table: 'project_search_days',
  primaryKey: 'id',
  autoIncrement: true,
  belongsTo: ['Project', 'Team'],

  traits: {
    useTimestamps: true,
  },

  indexes: [
    { name: 'project_search_days_project_day_unique', columns: ['project_id', 'day'], unique: true },
  ],

  attributes: {
    // YYYY-MM-DD, UTC.
    day: { required: true, fillable: true, validation: { rule: schema.string().min(10).max(10) } },
    searches: { required: true, fillable: true, default: 0, validation: { rule: schema.number().min(0) } },
  },
} as const)
