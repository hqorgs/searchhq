import { defineModel } from '@stacksjs/orm'
import { schema } from '@stacksjs/validation/runtime'

/**
 * Per-search analytics row for top queries, zero-result queries, and latency
 * percentiles (p50/p95) shown in the SearchHQ dashboard.
 */
export default defineModel({
  name: 'SearchQueryLog',
  table: 'search_query_logs',
  primaryKey: 'id',
  autoIncrement: true,
  belongsTo: ['Project', 'Team'],

  traits: {
    useTimestamps: true,
  },

  indexes: [
    { name: 'search_query_logs_project_created_idx', columns: ['project_id', 'created_at'] },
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
