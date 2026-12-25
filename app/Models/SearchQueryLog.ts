import { defineModel } from '@stacksjs/orm'
import { schema } from '@stacksjs/validation/runtime'

/**
 * Per-search analytics row for top queries, zero-result queries, and latency
 * percentiles (p50/p95) shown in the SearchHQ dashboard. Kept for 90 days.
 */
export default defineModel({
  name: 'SearchQueryLog',
  table: 'search_query_logs',
  primaryKey: 'id',
  autoIncrement: true,
  belongsTo: ['Project', 'Team'],

  traits: {
    useTimestamps: true,
    // Analytics looks back 90 days at most, today included. The scheduler
    // deletes what is older every night.
    gdpr: { retention: { days: 90, action: 'delete' }, purpose: 'Analytics of playground searches' },
  },

  indexes: [
    { name: 'search_query_logs_project_created_idx', columns: ['project_id', 'created_at'] },
    // The nightly prune, and deleting a team.
    { name: 'search_query_logs_created_idx', columns: ['created_at'] },
    { name: 'search_query_logs_team_idx', columns: ['team_id'] },
  ],

  attributes: {
    collection: { required: true, fillable: true, validation: { rule: schema.string().min(1).max(128) } },
    query: { required: true, fillable: true, default: '', validation: { rule: schema.string().max(500) } },
    mode: { required: true, fillable: true, default: 'lexical', validation: { rule: schema.string().max(32) } },
    hitCount: { required: true, fillable: true, default: 0, validation: { rule: schema.number().min(0) } },
    latencyMs: { required: true, fillable: true, default: 0, validation: { rule: schema.number().min(0) } },
    statusCode: { required: true, fillable: true, default: 200, validation: { rule: schema.number().min(100) } },
  },
} as const)
