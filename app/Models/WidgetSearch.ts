import { defineModel } from '@stacksjs/orm'
import { schema } from '@stacksjs/validation/runtime'

/**
 * What visitors of a customer's site searched for in the hosted widget, when
 * its page asks for that (`analytics`): one row a day for each text and
 * collection, and one more for each result of it that was opened. Counts
 * only, nothing about who searched. app/Support/widgetSearches.ts writes it.
 */
export default defineModel({
  name: 'WidgetSearch',
  table: 'widget_searches',
  primaryKey: 'id',
  autoIncrement: true,
  belongsTo: ['Project', 'Team'],

  traits: {
    useTimestamps: true,
    // As long as analytics looks back. The scheduler deletes what is older every night.
    gdpr: { retention: { days: 90, action: 'delete' }, purpose: 'Analytics of searches in the hosted widget' },
  },

  indexes: [
    { name: 'widget_searches_day_term_unique', columns: ['project_id', 'day', 'collection', 'term', 'document'], unique: true },
    // The nightly prune, and deleting a team.
    { name: 'widget_searches_created_idx', columns: ['created_at'] },
    { name: 'widget_searches_team_idx', columns: ['team_id'] },
  ],

  attributes: {
    // YYYY-MM-DD, UTC.
    day: { required: true, fillable: true, validation: { rule: schema.string().min(10).max(10) } },
    collection: { required: true, fillable: true, validation: { rule: schema.string().min(1).max(64) } },
    term: { required: true, fillable: true, validation: { rule: schema.string().min(1).max(200) } },
    // The id of the result that was opened. Empty in the row that counts the searches.
    document: { required: true, fillable: true, default: '', validation: { rule: schema.string().max(200) } },
    title: { required: true, fillable: true, default: '', validation: { rule: schema.string().max(200) } },
    // Searches, or for a document how often it was opened.
    times: { required: true, fillable: true, default: 0, validation: { rule: schema.number().min(0) } },
    // What the last of those searches found, and how many of them found nothing.
    hits: { required: true, fillable: true, default: 0, validation: { rule: schema.number().min(0) } },
    misses: { required: true, fillable: true, default: 0, validation: { rule: schema.number().min(0) } },
  },
} as const)
