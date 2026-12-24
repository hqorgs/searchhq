import { defineModel } from '@stacksjs/orm'
import { schema } from '@stacksjs/validation/runtime'

/**
 * What the check made every minute found, added up for one service and UTC day
 * (app/Support/serviceHealth.ts). The public status page draws its history.
 */
export default defineModel({
  name: 'HealthDay',
  table: 'health_days',
  primaryKey: 'id',
  autoIncrement: true,

  traits: {
    useTimestamps: true,
  },

  indexes: [
    { name: 'health_days_service_day_unique', columns: ['service', 'day'], unique: true },
  ],

  attributes: {
    service: { required: true, fillable: true, validation: { rule: schema.string().min(1).max(32) } },
    // YYYY-MM-DD, UTC.
    day: { required: true, fillable: true, validation: { rule: schema.string().min(10).max(10) } },
    checks: { required: true, fillable: true, default: 0, validation: { rule: schema.number().min(0) } },
    failed: { required: true, fillable: true, default: 0, validation: { rule: schema.number().min(0) } },
    // Minutes of the day, 0 to 1439. The first says from when checks were due
    // on the day they began, the last keeps a minute from counting twice.
    firstMinute: { required: true, fillable: true, validation: { rule: schema.number().min(0).max(1439) } },
    lastMinute: { required: true, fillable: true, validation: { rule: schema.number().min(0).max(1439) } },
  },
} as const)
