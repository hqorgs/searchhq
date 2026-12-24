import { defineModel } from '@stacksjs/orm'
import { schema } from '@stacksjs/validation/runtime'

/**
 * One stretch of a dedicated cluster's billable time at one price: opened when
 * the cluster starts running, closed when it is resized or destroyed. An
 * invoice bills each segment for the hours it overlaps the period, so a
 * cluster destroyed mid-month is billed for the hours it ran and a resize only
 * re-prices from the hour it happens in (app/Billing/billing.ts).
 */
export default defineModel({
  name: 'ClusterUsageSegment',
  table: 'cluster_usage_segments',
  primaryKey: 'id',
  autoIncrement: true,
  belongsTo: ['Cluster', 'Team'],

  traits: {
    useTimestamps: true,
  },

  indexes: [
    { name: 'cluster_usage_segments_team', columns: ['team_id'] },
    { name: 'cluster_usage_segments_cluster', columns: ['cluster_id'] },
    // A cluster is billed by one open segment at a time.
    { name: 'cluster_usage_segments_open_unique', columns: ['cluster_id'], unique: true, where: 'ended_at IS NULL' },
  ],

  attributes: {
    size: { required: true, fillable: true, validation: { rule: schema.string().max(32) } },
    nodes: { required: true, fillable: true, default: 1, validation: { rule: schema.number().min(1) } },
    // Cents per hour for every node of the cluster together.
    rateCents: { required: true, fillable: true, default: 0, validation: { rule: schema.number().min(0) } },
    // When the cluster itself started. Its billed hours are counted from here,
    // so a resize inside an hour does not start another.
    runningSince: { required: false, nullable: true, fillable: true, validation: { rule: schema.string().max(64).optional() } },
    startedAt: { required: true, fillable: true, validation: { rule: schema.string().max(64) } },
    endedAt: { required: false, nullable: true, fillable: true, validation: { rule: schema.string().max(64).optional() } },
  },
} as const)
