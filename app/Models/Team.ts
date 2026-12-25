import { defineModel, teamMembershipOwnership } from '@stacksjs/orm'
import { schema } from '@stacksjs/validation/runtime'

/**
 * The framework's Team, plus the project the dashboard opens on. A team is
 * the account: projects, API keys, members and (later) billing belong to it.
 * Its people are managed through the framework's `/api/teams/{id}/...` routes.
 */
export default defineModel({
  name: 'Team',
  table: 'teams',
  primaryKey: 'id',
  autoIncrement: true,

  // The owner column is the primary key: a caller may write the team they are
  // actually a member of, resolved by the same auth path every other
  // team-scoped model uses.
  ownership: teamMembershipOwnership(),

  traits: {
    useUuid: true,
    useTimestamps: true,
    useSearch: {
      displayable: ['id', 'name', 'description', 'memberCount', 'createdAt'],
      searchable: ['name', 'description'],
      sortable: ['name', 'createdAt', 'updatedAt', 'memberCount'],
      filterable: ['status'],
    },

    useSeeder: {
      count: 5,
    },

    // Read-only, as the framework's Team: membership scoping cannot tell a
    // viewer from an owner, so generated writes would let any member rename
    // or delete the team.
    useApi: {
      uri: 'teams',
      routes: ['index', 'show'],
      middleware: ['auth'],
    },
  },

  hasMany: ['TeamMember', 'TeamInvitation'],

  attributes: {
    // Not unique: every sign-up gets a personal team named after its owner
    // ("Ada's Team"), and two people may share a name. Teams are told apart
    // by id and uuid.
    name: {
      order: 1,
      fillable: true,
      validation: {
        rule: schema.string().required().min(2).max(100),
      },
      factory: faker => faker.company.name(),
    },

    description: {
      order: 2,
      fillable: true,
      validation: {
        rule: schema.string().max(500),
      },
      factory: faker => faker.company.catchPhrase(),
    },

    memberCount: {
      order: 3,
      fillable: false,
      default: 0,
      validation: {
        rule: schema.number().min(0),
      },
    },

    status: {
      order: 4,
      fillable: true,
      validation: {
        rule: schema.string(),
      },
      factory: faker => faker.helpers.arrayElement(['active', 'inactive']),
    },

    // The project the dashboard opens on when none is chosen. Written by
    // UpdateTeamSettingsAction, which checks the project is the team's own
    // and not archived, and at sign-up by
    // app/Listeners/Projects/CreateDefaultProject.ts; archiving it clears this.
    defaultProjectId: {
      order: 5,
      fillable: false,
      required: false,
      validation: {
        rule: schema.number().min(1),
      },
      factory: () => null,
    },

    // The last audit entry sent to the team's webhooks (app/Audit/webhooks.ts).
    // Null while it has never had one.
    auditSentId: {
      order: 6,
      type: 'bigint',
      fillable: false,
      hidden: true,
      required: false,
      validation: {
        rule: schema.number().min(0),
      },
      factory: () => null,
    },

    // Its people reach nothing of the team until their account has two-factor
    // sign-in (app/Support/teamSecurity.ts). Written by UpdateTeamSettingsAction.
    requiresTwoFactor: {
      order: 7,
      fillable: false,
      hidden: true,
      required: false,
      default: false,
      validation: {
        rule: schema.boolean(),
      },
      factory: () => false,
    },
  },

  dashboard: {
    columns: ['name', 'memberCount', 'status', 'createdAt'],
    fields: {
      memberCount: { label: 'Members' },
      description: { input: 'longtext' },
    },
    highlight: true,
  },
} as const)
