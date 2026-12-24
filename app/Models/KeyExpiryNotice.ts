import { defineModel } from '@stacksjs/orm'
import { schema } from '@stacksjs/validation/runtime'

/**
 * A warning that an API key is about to expire, so each is sent once
 * (app/Support/keyExpiry.ts). It names the date it warned about: a key given
 * another one is warned about again. Dropped once the date is past.
 */
export default defineModel({
  name: 'KeyExpiryNotice',
  table: 'key_expiry_notices',
  primaryKey: 'id',
  autoIncrement: true,

  traits: {
    useTimestamps: true,
  },

  indexes: [
    { name: 'key_expiry_notices_key_date_days_unique', columns: ['key_id', 'key_expires_at', 'days'], unique: true },
  ],

  attributes: {
    keyId: { required: true, fillable: true, validation: { rule: schema.number().min(1) } },
    // As ISO text, so it sorts and compares.
    keyExpiresAt: { required: true, fillable: true, validation: { rule: schema.string().min(1).max(32) } },
    days: { required: true, fillable: true, validation: { rule: schema.number().min(1) } },
  },
} as const)
