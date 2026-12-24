import { defineModel } from '@stacksjs/orm'
import { schema } from '@stacksjs/validation/runtime'

/**
 * A namespace of a deleted project that the engine still has to erase, with
 * its documents and keys. Written in the transaction that deletes the project
 * (app/Support/erase.ts), so an engine that is down only delays it. Kept for a
 * while after, because a restored backup can bring the namespace back.
 */
export default defineModel({
  name: 'NamespacePurge',
  table: 'namespace_purges',
  primaryKey: 'id',
  autoIncrement: true,

  traits: {
    useTimestamps: true,
  },

  indexes: [
    { name: 'namespace_purges_namespace_unique', columns: ['namespace'], unique: true },
  ],

  attributes: {
    namespace: { required: true, fillable: true, validation: { rule: schema.string().min(1).max(255) } },
    // As ISO text; empty until the engine has erased it.
    purgedAt: { fillable: true, validation: { rule: schema.string().max(32) } },
    attempts: { fillable: true, default: 0, validation: { rule: schema.number().min(0) } },
  },
} as const)
