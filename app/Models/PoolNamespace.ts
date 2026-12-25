import { defineModel } from '@stacksjs/orm'
import { schema } from '@stacksjs/validation/runtime'

/**
 * Shared-pool namespace provisioned on a zig-search node for a project.
 * Enforces tier quotas (`maxCollections`, `maxDocuments`, `searchesPerSecond`)
 * inside the engine itself and stores the project's internal engine admin key.
 */
export default defineModel({
  name: 'PoolNamespace',
  table: 'pool_namespaces',
  primaryKey: 'id',
  autoIncrement: true,
  belongsTo: ['Project', 'Team'],

  traits: {
    useUuid: true,
    useTimestamps: true,
  },

  indexes: [
    { name: 'pool_namespaces_project_unique', columns: ['project_id'], unique: true },
    { name: 'pool_namespaces_name_unique', columns: ['namespace'], unique: true },
    { name: 'pool_namespaces_team_idx', columns: ['team_id'] },
  ],

  attributes: {
    namespace: { required: true, fillable: true, validation: { rule: schema.string().min(1).max(128) } },
    planTier: { required: true, fillable: true, default: 'free', validation: { rule: schema.string().min(1).max(32) } },
    maxCollections: { required: true, fillable: true, default: 5, validation: { rule: schema.number().min(0) } },
    maxDocuments: { required: true, fillable: true, default: 50_000, validation: { rule: schema.number().min(0) } },
    searchesPerSecond: { required: true, fillable: true, default: 10, validation: { rule: schema.number().min(0) } },
    engineKeyId: { required: false, fillable: true, validation: { rule: schema.string().max(64) } },
    // The namespace's engine admin key, AES-256-GCM under APP_KEY at rest.
    engineAdminKey: { required: false, fillable: true, encrypted: true, validation: { rule: schema.string().max(256) } },
    status: { required: true, fillable: true, default: 'provisioned', validation: { rule: schema.string().max(32) } },
    lastSyncedAt: { required: false, fillable: true, validation: { rule: schema.string().max(64) } },
    // The engine's lifetime search counter for this namespace at the last
    // usage sync, and searches the dashboard playground already billed since
    // then (app/Billing/usage-sync.ts subtracts them so they bill once).
    engineSearchesSeen: { type: 'bigint', required: true, fillable: true, default: 0, validation: { rule: schema.number().min(0) } },
    pendingAppSearches: { required: true, fillable: true, default: 0, validation: { rule: schema.number().min(0) } },
    // The last time that counter was read, and when ops was told that it
    // cannot be: searches made meanwhile are unbilled until it can.
    meteredAt: { required: false, nullable: true, fillable: true, validation: { rule: schema.string().max(64).optional() } },
    meteringAlertedAt: { required: false, nullable: true, fillable: true, validation: { rule: schema.string().max(64).optional() } },
    // The share of `maxDocuments` (80 or 100 percent) the team was last told about.
    documentNoticePercent: { required: true, fillable: true, default: 0, validation: { rule: schema.number().min(0) } },
  },
} as const)
