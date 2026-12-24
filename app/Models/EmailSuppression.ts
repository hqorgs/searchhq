import { defineModel } from '@stacksjs/orm'
import { schema } from '@stacksjs/validation/runtime'

/**
 * Addresses that bounced, complained or unsubscribed. The mailer reads it before
 * every send and mails everyone when the table is missing. It has no API: the
 * rows are other people's addresses.
 */
export default defineModel({
  name: 'EmailSuppression',
  table: 'email_suppressions',
  primaryKey: 'id',
  autoIncrement: true,

  indexes: [
    {
      name: 'email_suppressions_email_type_unique',
      columns: ['email', 'type'],
      unique: true,
    },
  ],

  ownership: false,

  traits: {
    gdpr: { subject: { email: 'email' }, erasure: 'keep', basis: 'legal_obligation', purpose: 'Honouring bounces and complaints, which needs the address it suppresses' },
    useTimestamps: true,
  },

  attributes: {
    email: {
      personal: true,
      required: true,
      fillable: true,
      validation: {
        rule: schema.string().email().required().max(320),
      },
    },
    type: {
      required: true,
      fillable: true,
      validation: {
        rule: schema.enum(['bounce', 'complaint', 'unsubscribe', 'manual']),
      },
    },
    reason: {
      required: false,
      fillable: true,
      validation: {
        rule: schema.string().max(2000),
      },
    },
  },

  dashboard: { enabled: false },
} as const)
