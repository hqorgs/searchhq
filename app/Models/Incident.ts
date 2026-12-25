import { defineModel } from '@stacksjs/orm'
import { schema } from '@stacksjs/validation/runtime'

/**
 * Something that went wrong, as the public status page tells it
 * (app/Support/incidents.ts). The check made every minute opens and ends one
 * by itself; operators write the rest with `./buddy incident`.
 */
export default defineModel({
  name: 'Incident',
  table: 'incidents',
  primaryKey: 'id',
  autoIncrement: true,
  hasMany: ['IncidentUpdate'],

  traits: {
    useUuid: true,
    useTimestamps: true,
  },

  attributes: {
    title: { required: true, fillable: true, validation: { rule: schema.string().min(1).max(200) } },
    // `database`, `search`, or `all` for the whole of SearchHQ.
    service: { required: true, fillable: true, validation: { rule: schema.string().min(1).max(32) } },
    // ISO 8601 in UTC.
    startedAt: { required: true, fillable: true, validation: { rule: schema.string().max(32) } },
    // Empty while it goes on.
    resolvedAt: { required: false, fillable: true, validation: { rule: schema.string().max(32) } },
    // Opened by the check rather than a person: only such a one ends by itself.
    automatic: { required: false, fillable: true, default: false, validation: { rule: schema.boolean() } },
  },
} as const)
