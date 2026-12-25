import type { ProjectRow } from '../Support/rows'
import type { MeterReading } from '@stacksjs/hq/service'
import type { HqProject, ProjectStore } from './adapter'
import { verifyApiKeyValue } from '@stacksjs/auth'
import { authLinkBase } from '@stacksjs/auth/link-url'
import { config } from '@stacksjs/config'
import { db, getDatabaseDialect } from '@stacksjs/database'
import { HttpError } from '@stacksjs/error-handling'
import { createHqService, sqlConnectCodeStore } from '@stacksjs/hq/service'
import { isUniqueViolation } from '@stacksjs/orm'
import { ensureTeamBilling, getTierSpec } from '../Billing/billing'
import Project from '../Models/Project'
import { activeKeyCount, checkKeyRules, projectOwner } from '../Support/apiKeys'
import { auditKey } from '../Support/audit'
import { issueProjectKey, revokeProjectKey } from '../Support/projectKeys'
import { requireRoomForProject, uniqueSlug } from '../Support/projects'
import { offerDefaultProject } from '../Support/team-settings'
import { getNamespaceUsage, requestProjectNamespace } from '../Support/zigSearchPool'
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
 * What the read key may do: search, and read collections and usage. `usage:read`
 * is what makes a key a read key for `GET /api/v1/usage`, so the ingest key,
 * which lacks it, is refused there.
 */
export const READ_ACTIONS = ['search', 'collections:read', 'usage:read']

/** The scope `GET /api/v1/usage` requires of the key presented to it. */
export const USAGE_SCOPE = 'usage:read'

const dialect = getDatabaseDialect() as 'sqlite' | 'mysql' | 'postgres'

function toHqProject(project: ProjectRow): HqProject {
  return { id: String(project.uuid), name: String(project.name), ownerId: String(project.team_id) }
}

/** The team's active project by its public id, or null. */
async function findActiveProject(ownerId: string, uuid: string): Promise<ProjectRow | null> {
  const project = await Project.where('uuid', uuid).where('team_id', Number(ownerId)).first() as ProjectRow | null
  return project && !project.archivedAt ? project : null
}

async function issueKey(project: ProjectRow, name: string, actions: string[]) {
  const rules = checkKeyRules({ type: 'scoped', actions, collections: [], allowedOrigins: [], allowedIps: [] })
  const created = await issueProjectKey(project, { name, rules })
  await auditKey('created', project, created.key, { properties: { actions: rules.actions, collections: [], via: 'hq:connect' } })
  return created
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
    await requireRoomForProject(teamId)
    let project: ProjectRow | undefined
    while (!project) {
      // The slug before the name: of two approvals racing for one name, the
      // later either finds the project here or loses the slug and looks again.
      const slug = await uniqueSlug(teamId, trimmed)
      const existing = await sqlProjectStore.findOwnedByName(ownerId, trimmed)
      if (existing)
        return existing
      try {
        project = await Project.create({ name: trimmed, slug, team_id: teamId }) as ProjectRow
      }
      catch (error) {
        if (!isUniqueViolation(error))
          throw error
      }
    }
    await requireRoomForProject(teamId, Number(project.id))
    await offerDefaultProject(teamId, Number(project.id))
    await requestProjectNamespace(project)
    return toHqProject(project)
  },

  async issueKeys(hqProject) {
    const project = await findActiveProject(hqProject.ownerId, hqProject.id)
    if (!project)
      throw new HttpError(404, 'Project not found.')
    const max = config.searchhq.keys.maxPerProject
    if (activeKeyCount(Number(project.id)) + 2 > max)
      throw new HttpError(409, `${project.name} already has the most active keys a project may have (${max}); revoke one in the dashboard and run the command again.`)
    const ingest = await issueKey(project, `${project.name} (hq:connect ingest)`, INGEST_ACTIONS)
    try {
      return { ingestKey: ingest.plaintext, readKey: (await issueKey(project, `${project.name} (hq:connect read)`, READ_ACTIONS)).plaintext }
    }
    catch (error) {
      // Nobody will ever be shown the first key, so it must not stay valid.
      await revokeProjectKey(ingest.key)
      await auditKey('revoked', project, ingest.key, { properties: { reason: 'connect_failed' } })
      throw error
    }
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
    limit: tier.includedSearches || null,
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
      { meter: 'documents', used: Number(namespace.documents), limit: tier.maxDocuments || null, policy: 'hard-request' },
      { meter: 'collections', used: Number(namespace.collections), limit: tier.maxCollections || null, policy: 'hard-request' },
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
