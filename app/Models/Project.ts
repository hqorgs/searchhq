import { defineModel } from '@stacksjs/orm'
import { schema } from '@stacksjs/validation/runtime'

/**
 * A project under a team: what API keys belong to, and later what a search
 * namespace on the shared pool or a dedicated cluster is created for.
 * Archiving keeps the row; the keys it owns are revoked.
 */
export default defineModel({
  name: 'Project',
  table: 'projects',
  primaryKey: 'id',
  autoIncrement: true,
  belongsTo: ['Team'],

  traits: {
    useUuid: true,
    useTimestamps: true,
    useSeeder: { count: 3 },
    // Who changed which project, in the team's audit log.
    useActivityLog: true,
  },

  indexes: [{ name: 'projects_team_slug_unique', columns: ['team_id', 'slug'], unique: true }],

  attributes: {
    name: { required: true, fillable: true, validation: { rule: schema.string().min(1).max(100) }, factory: faker => faker.commerce.productName() },
    slug: { required: true, fillable: true, validation: { rule: schema.string().min(1).max(100) }, factory: faker => faker.helpers.slugify(faker.lorem.words(2)).toLowerCase() },
    archivedAt: { required: false, fillable: true, validation: { rule: schema.timestamp() }, factory: () => null },
  },
} as const)
