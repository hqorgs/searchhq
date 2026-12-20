import type { MeterReading } from '@stacksjs/hq/service'
import type { HqProject, ProjectStore } from './adapter'
import { createApiKey, verifyApiKeyValue } from '@stacksjs/auth'
import { authLinkBase } from '@stacksjs/auth/link-url'
import { config } from '@stacksjs/config'
import { db, getDatabaseDialect } from '@stacksjs/database'
import { HttpError } from '@stacksjs/error-handling'
import { createHqService, sqlConnectCodeStore } from '@stacksjs/hq/service'
import { ensureTeamBilling, getTierSpec } from '../Billing/billing'
import Project from '../Models/Project'
import { activeKeyCount, checkKeyRules, kindFor, originsFor, projectOwner, scopesFor } from '../Support/apiKeys'
import { auditKey } from '../Support/audit'
import { uniqueSlug } from '../Support/projects'
import { getNamespaceUsage, provisionProjectNamespace } from '../Support/zigSearchPool'
import { createSearchhqAdapter } from './adapter'

/**
 * The HQ service wired to SearchHQ: a connect lands on one of the approving
 * team's real projects, its keys are ordinary project API keys
 * (app/Support/apiKeys.ts, listed and revocable in the dashboard), and codes
 * wait in `hq_connect_codes`, which holds only a hash of each code and the
 * keys sealed under a key derived from it. routes/hq.ts mounts it.
 */

/**
 * What the ingest key may do: everything an app needs to build and serve its
 * index, but not manage keys or read billing.
 */
export const INGEST_ACTIONS = ['search', 'documents:read', 'documents:write', 'collections:read', 'collections:write', 'aliases:write', 'synonyms:write', 'curation:write']

/**
 * What the read key may do: search, read, and read usage. `usage:read` is what
 * makes a key a read key for `GET /api/v1/usage`, so the ingest key, which
 * lacks it, is refused there.
 */
export const READ_ACTIONS = ['search', 'documents:read', 'collections:read', 'usage:read']

/** The scope `GET /api/v1/usage` requires of the key presented to it. */
export const USAGE_SCOPE = 'usage:read'

const dialect = getDatabaseDialect() as 'sqlite' | 'mysql' | 'postgres'

/** A project row as the ORM answers it. */
type ProjectRow = { id: unknown, uuid: unknown, slug: unknown, name: unknown, team_id?: unknown, archivedAt?: unknown } & Record<string, any>

function toHqProject(project: ProjectRow): HqProject {
  return { id: String(project.uuid), name: String(project.name), ownerId: String(project.team_id ?? project.teamId) }
}

/** The team's active project by its public id, or null. */
async function findActiveProject(ownerId: string, uuid: string): Promise<ProjectRow | null> {
  const project = await Project.where('uuid', uuid).where('team_id', Number(ownerId)).first() as ProjectRow | null
  return project && !project.archivedAt ? project : null
}

async function issueKey(project: ProjectRow, name: string, actions: string[]) {
  const rules = checkKeyRules({ type: 'scoped', actions, collections: [], allowedOrigins: [], allowedIps: [] })
  const { plaintext, key } = await createApiKey({
    owner: projectOwner(Number(project.id)),
    name,
    kind: kindFor(rules.type),
    scopes: scopesFor(rules),
    allowedOrigins: originsFor(rules),
    allowedIps: [],
  })
  await auditKey('created', project, key, { properties: { actions: rules.actions, collections: [], via: 'hq:connect' } })
  return plaintext
}

export const sqlProjectStore: ProjectStore = {
  async findOwnedByName(ownerId, name) {
    // A team has a handful of projects, so they are compared here rather
    // than in SQL, which spells a case-insensitive match differently per
    // dialect.
    const wanted = name.trim().toLowerCase()
    const projects = await Project.where('team_id', Number(ownerId)).get() as ProjectRow[]
    const match = projects.find(project => !project.archivedAt && String(project.name).toLowerCase() === wanted)
    return match ? toHqProject(match) : null
  },

  async create(ownerId, name) {
    const teamId = Number(ownerId)
    const trimmed = name.trim().slice(0, 100)
    let project: ProjectRow
    try {
      project = await Project.create({ name: trimmed, slug: await uniqueSlug(teamId, trimmed), team_id: teamId }) as ProjectRow
    }
    catch (error) {
      // Two approvals racing for one name: the unique (team_id, slug) lets
      // one insert win, and the other reuses its project.
      const existing = await sqlProjectStore.findOwnedByName(ownerId, trimmed)
      if (existing)
        return existing
      throw error
    }
    await provisionProjectNamespace(project)
    return toHqProject(project)
  },

  async issueKeys(hqProject) {
    const project = await findActiveProject(hqProject.ownerId, hqProject.id)
    if (!project)
      throw new HttpError(404, 'Project not found.')
    const max = config.searchhq.keys.maxPerProject
    if (await activeKeyCount(Number(project.id)) + 2 > max)
      throw new HttpError(409, `${project.name} already has the most active keys a project may have (${max}); revoke one in the dashboard and run the command again.`)
    const ingestKey = await issueKey(project, `${project.name} (hq:connect ingest)`, INGEST_ACTIONS)
    const readKey = await issueKey(project, `${project.name} (hq:connect read)`, READ_ACTIONS)
    return { ingestKey, readKey }
  },

  async findByReadKey(readKey) {
    const verified = await verifyApiKeyValue(readKey, { scopes: [USAGE_SCOPE] })
    if (!verified.ok || verified.key.ownerType !== projectOwner(0).type)
      return null
    const project = await Project.find(Number(verified.key.ownerId)) as ProjectRow | null
    return project && !project.archivedAt ? toHqProject(project) : null
  },
}

/**
 * The team's standing on what its plan limits: searches this period, and the
 * documents and collections in the read key's project.
 */
async function usage(principal: { owner: string, project?: string }): Promise<MeterReading[]> {
  const billing = await ensureTeamBilling(Number(principal.owner))
  const tier = getTierSpec(String(billing.planTier ?? 'free'))
  const readings: MeterReading[] = [{
    meter: 'searches',
    used: Number(billing.monthlySearches ?? 0),
    limit: tier.includedSearches,
    policy: tier.allowOverage ? 'overage' : 'hard-request',
  }]

  const project = principal.project ? await findActiveProject(principal.owner, principal.project) : null
  if (project) {
    let namespace
    try {
      namespace = await getNamespaceUsage(project)
    }
    catch {
      // An engine failure is ours, not the caller's: never pass the engine's
      // own status through, where a 401 would read as a bad read key.
      throw new HttpError(502, 'Usage is unavailable right now. Try again shortly.')
    }
    readings.push(
      { meter: 'documents', used: Number(namespace.documents), limit: tier.maxDocuments, policy: 'hard-request' },
      { meter: 'collections', used: Number(namespace.collections), limit: tier.maxCollections, policy: 'hard-request' },
    )
  }
  return readings
}

export const searchhqAdapter = createSearchhqAdapter({
  projects: sqlProjectStore,
  codes: sqlConnectCodeStore(db, { dialect }),
  // `config.app.url` as a URL: a bare host gains https://, no trailing slash.
  origin: authLinkBase,
  usage,
})

export const hq = createHqService(searchhqAdapter)
