/**
 * SearchHQ's own settings: the rules for API keys and what each team role may
 * do. Read as `config.searchhq`.
 */
const searchhq = {
  keys: {
    /** The overlap a rotation gets when it names none. */
    rotationOverlapSeconds: 24 * 60 * 60,
    /** The overlaps a member may choose when rotating: none, an hour, a day, a week. */
    rotationOverlapChoices: [0, 60 * 60, 24 * 60 * 60, 7 * 24 * 60 * 60],
    /** Active keys per project, a bound on abuse rather than a plan limit. */
    maxPerProject: 50,
    /** Collection patterns one key may be limited to. */
    maxCollectionsPerKey: 20,
  },

  /**
   * What each team role may do. The API checks every request against this
   * matrix (`teamCan` in app/Support/team-permissions.ts); the dashboard reads
   * it through `GET /api/team` to show only the controls a role holds.
   */
  teamPermissions: {
    'keys.view': ['owner', 'admin', 'member', 'viewer'],
    'keys.manage': ['owner', 'admin', 'member'],
    'projects.manage': ['owner', 'admin', 'member'],
    'members.manage': ['owner', 'admin'],
    'audit.view': ['owner', 'admin'],
    'billing.manage': ['owner', 'billing'],
  } satisfies Record<string, readonly string[]>,
}

export type SearchhqConfig = typeof searchhq

declare module '@stacksjs/types' {
  interface ConfigNamespaces {
    searchhq: SearchhqConfig
  }
}

export default searchhq
