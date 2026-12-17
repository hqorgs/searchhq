import { defineModel } from '@stacksjs/orm'
import { schema } from '@stacksjs/validation/runtime'

/**
 * A dedicated zig-search cluster owned by a team: provisioned, resized,
 * replaced and destroyed through ts-cloud managed-service lifecycle plans.
 */
export default defineModel({
  name: 'Cluster',
  table: 'clusters',
  primaryKey: 'id',
  autoIncrement: true,
  belongsTo: ['Team'],

  traits: {
    useUuid: true,
    useTimestamps: true,
    useActivityLog: true,
  },

  indexes: [
    { name: 'clusters_team_slug_unique', columns: ['team_id', 'slug'], unique: true },
    { name: 'clusters_hostname_unique', columns: ['hostname'], unique: true },
  ],

  attributes: {
    projectId: { required: false, fillable: true, validation: { rule: schema.number().min(1) } },
    name: { required: true, fillable: true, validation: { rule: schema.string().min(1).max(100) } },
    slug: { required: true, fillable: true, validation: { rule: schema.string().min(1).max(100) } },
    region: { required: true, fillable: true, validation: { rule: schema.string().min(2).max(32) } },
    size: { required: true, fillable: true, validation: { rule: schema.string().min(2).max(64) } },
    replicas: { required: true, fillable: true, default: 0, validation: { rule: schema.number().min(0).max(5) } },
    vcpus: { required: true, fillable: true, default: 2, validation: { rule: schema.number().min(1) } },
    memoryMb: { required: true, fillable: true, default: 4096, validation: { rule: schema.number().min(512) } },
    storageGb: { required: true, fillable: true, default: 80, validation: { rule: schema.number().min(20) } },
    hourlyCents: { required: true, fillable: true, default: 10, validation: { rule: schema.number().min(0) } },
    hostname: { required: true, fillable: true, validation: { rule: schema.string().min(3).max(255) } },
    version: { required: true, fillable: true, default: 'latest', validation: { rule: schema.string().max(64) } },
    status: { required: true, fillable: true, default: 'provisioning', validation: { rule: schema.string().max(32) } },
    planJson: { required: false, fillable: true, validation: { rule: schema.string() } },
    lastHealthCheckAt: { required: false, fillable: true, validation: { rule: schema.string().max(64) } },
    deletedAt: { required: false, fillable: true, validation: { rule: schema.string().max(64) } },
  },
} as const)
