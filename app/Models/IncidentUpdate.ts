import { defineModel } from '@stacksjs/orm'
import { schema } from '@stacksjs/validation/runtime'

/** One message about an incident, as the status page and its feed show it. */
export default defineModel({
  name: 'IncidentUpdate',
  table: 'incident_updates',
  primaryKey: 'id',
  autoIncrement: true,
  belongsTo: ['Incident'],

  traits: {
    useTimestamps: true,
  },

  indexes: [
    { name: 'incident_updates_incident_idx', columns: ['incident_id'] },
  ],

  attributes: {
    // `investigating`, `identified`, `monitoring` or `resolved`.
    status: { required: true, fillable: true, validation: { rule: schema.string().min(1).max(32) } },
    message: { required: true, fillable: true, validation: { rule: schema.string().min(1).max(2000) } },
    // ISO 8601 in UTC.
    postedAt: { required: true, fillable: true, validation: { rule: schema.string().max(32) } },
  },
} as const)
