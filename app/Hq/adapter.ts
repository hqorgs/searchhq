import type { ConnectCodeStore, ConnectGrant, HqServiceAdapter, MeterReading, ReadPrincipal } from '@stacksjs/hq/service'

/**
 * SearchHQ's side of the HQ connect contract (`@stacksjs/hq/service`).
 *
 * `buddy hq:connect searchhq` asks for a code. A signed-in member approves it
 * on /cli/connect by typing the confirmation code their terminal shows, and
 * the CLI then collects the project's keys. The package owns the codes and
 * the wire format. This file decides what they mean here: which project,
 * which keys, and what a read key may see.
 *
 * Projects belong to teams in SearchHQ, so the account a connect is approved
 * for is the approver's current team, not the approver. Who may approve
 * (a verified member whose role holds `keys.manage`) is enforced by the
 * route's middleware in routes/hq.ts.
 *
 * Nothing in this file touches the database. It is handed a `ProjectStore`,
 * which is what lets the package's contract suite run against the same code
 * the routes use (tests/hq-service.test.ts).
 */

export interface HqProject {
  /** The project's public id (its uuid). */
  id: string
  name: string
  /** The team usage is metered against. */
  ownerId: string
}

export interface ProjectStore {
  /** The team's active project of this name, compared case-insensitively. */
  findOwnedByName: (ownerId: string, name: string) => Promise<HqProject | null>
  /** Create it, or answer the one a concurrent connect just created. */
  create: (ownerId: string, name: string) => Promise<HqProject>
  /**
   * Mint a key pair for the project: the ingest key the app indexes with and
   * the read key its server searches and reads usage with. This is the only
   * time either is readable; what is kept is a hash.
   */
  issueKeys: (project: HqProject) => Promise<{ ingestKey: string, readKey: string }>
  /** The project a presented read key belongs to, or null for anything else, an ingest key included. */
  findByReadKey: (readKey: string) => Promise<HqProject | null>
}

/** The signed-in member approving a connect, and the team they are acting for. */
export interface HqUser {
  id: number | string
  teamId: number | string | null | undefined
}

export interface SearchhqAdapterDeps {
  projects: ProjectStore
  codes: ConnectCodeStore
  /** Public web origin, no trailing slash. */
  origin: () => string
  /** The team's standing on every meter, for the project the read key belongs to. */
  usage: (principal: ReadPrincipal) => Promise<MeterReading[]>
}

export function createSearchhqAdapter(deps: SearchhqAdapterDeps): HqServiceAdapter<HqUser> {
  async function provision(user: HqUser, { app }: { app: string }): Promise<ConnectGrant> {
    if (!user?.id)
      throw new TypeError('A connect can only be approved by a signed-in user.')
    const ownerId = String(user.teamId ?? '')
    if (!ownerId)
      throw new TypeError('A connect can only be approved by a member of a team.')

    const project = await deps.projects.findOwnedByName(ownerId, app) ?? await deps.projects.create(ownerId, app)
    // A reused project gets a fresh pair for this connect: keys are stored
    // hashed, so the ones a first machine was given cannot be handed out
    // again, and each machine's pair can be revoked alone.
    const { ingestKey, readKey } = await deps.projects.issueKeys(project)
    return {
      project: { id: project.id, name: project.name },
      ingestKey,
      readKey,
      dashboardUrl: `${deps.origin()}/dashboard/keys?project=${encodeURIComponent(project.id)}`,
    }
  }

  async function authenticateReadKey(readKey: string): Promise<ReadPrincipal | null> {
    const project = await deps.projects.findByReadKey(readKey)
    // Usage is the team's, so the team is the principal.
    return project ? { owner: project.ownerId, project: project.id } : null
  }

  return {
    service: 'searchhq',
    approveUrl: code => `${deps.origin()}/cli/connect?code=${encodeURIComponent(code)}`,
    upgradeUrl: () => `${deps.origin()}/pricing`,
    codes: deps.codes,
    provision,
    authenticateReadKey,
    usage: principal => deps.usage(principal),
  }
}

/** A `ProjectStore` held in memory, for tests. */
export function createMemoryProjectStore(): ProjectStore {
  const projects = new Map<string, HqProject>()
  const readKeys = new Map<string, HqProject>()
  const key = (ownerId: string, name: string): string => `${ownerId}/${name.toLowerCase()}`
  return {
    async findOwnedByName(ownerId, name) {
      return projects.get(key(ownerId, name)) ?? null
    },
    async create(ownerId, name) {
      const existing = projects.get(key(ownerId, name))
      if (existing)
        return existing
      const project = { id: crypto.randomUUID(), name, ownerId }
      projects.set(key(ownerId, name), project)
      return project
    },
    async issueKeys(project) {
      const pair = { ingestKey: `searchhq_sk_ingest_${crypto.randomUUID()}`, readKey: `searchhq_sk_read_${crypto.randomUUID()}` }
      readKeys.set(pair.readKey, project)
      return pair
    },
    async findByReadKey(readKey) {
      return readKeys.get(readKey) ?? null
    },
  }
}
