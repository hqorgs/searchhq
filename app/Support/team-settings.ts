/**
 * A team's own settings: which project the dashboard opens on, and whether
 * everyone needs two-factor sign-in. Reads are for every member; writes are owners' and admins', checked by the route
 * (`settings.manage`), and each change goes in the audit log.
 */

import { db } from '@stacksjs/database'
import { HttpError } from '@stacksjs/error-handling'
import { logActivity } from '@stacksjs/orm'
import { hasTwoFactor, membersWithoutTwoFactor, teamRequiresTwoFactor } from './teamSecurity'

export interface TeamSettings {
  id: number
  name: string
  default_project: string | null
  projects: Array<{ uuid: string, name: string }>
  requires_two_factor: boolean
  /** Members who have not set it up, by name. */
  without_two_factor: string[]
}

async function activeProjects(teamId: number): Promise<Array<{ id: number, uuid: string, name: string }>> {
  return await db.selectFrom('projects').select(['id', 'uuid', 'name'])
    .where('team_id', '=', teamId)
    .where('archived_at', 'is', null)
    .orderBy('name')
    .execute() as Array<{ id: number, uuid: string, name: string }>
}

export async function teamSettings(teamId: number): Promise<TeamSettings | null> {
  const team = await db.selectFrom('teams').select(['id', 'name', 'default_project_id'])
    .where('id', '=', teamId)
    .executeTakeFirst() as { id: number, name: string, default_project_id: number | null } | undefined
  if (!team)
    return null
  const projects = await activeProjects(teamId)
  const current = projects.find(project => Number(project.id) === Number(team.default_project_id))
  return {
    id: Number(team.id),
    name: String(team.name),
    default_project: current?.uuid ?? null,
    projects: projects.map(project => ({ uuid: String(project.uuid), name: String(project.name) })),
    requires_two_factor: teamRequiresTwoFactor(teamId),
    without_two_factor: membersWithoutTwoFactor(teamId),
  }
}

/** Apply `{ default_project?, requires_two_factor? }` as `userId`; 422 for anything else wrong. */
export async function updateTeamSettings(teamId: number, userId: number, input: Record<string, unknown>): Promise<TeamSettings> {
  const before = await teamSettings(teamId)
  if (!before)
    throw new HttpError(403, 'You must belong to a team.')

  const set: Record<string, unknown> = {}
  const changes: Record<string, { from: unknown, to: unknown }> = {}

  if ('default_project' in input) {
    const value = input.default_project
    if (value !== null && typeof value !== 'string')
      throw new HttpError(422, 'default_project must be a project id or null.')
    let projectId: number | null = null
    if (typeof value === 'string') {
      const project = await db.selectFrom('projects').select(['id']).where('team_id', '=', teamId).where('uuid', '=', value).where('archived_at', 'is', null).executeTakeFirst()
      if (!project)
        throw new HttpError(422, 'default_project must be one of the team\'s projects that is not archived.')
      projectId = Number(project.id)
    }
    if ((value ?? null) !== before.default_project) {
      set.default_project_id = projectId
      changes.default_project = { from: before.default_project, to: value ?? null }
    }
  }

  if ('requires_two_factor' in input) {
    const value = input.requires_two_factor
    if (typeof value !== 'boolean')
      throw new HttpError(422, 'requires_two_factor must be true or false.')
    if (value && !await hasTwoFactor(userId))
      throw new HttpError(422, 'Set up two-factor authentication for your own account first, or you would lock yourself out.')
    if (value !== before.requires_two_factor) {
      set.requires_two_factor = value
      changes.requires_two_factor = { from: before.requires_two_factor, to: value }
    }
  }

  if (Object.keys(set).length === 0)
    return before

  await db.updateTable('teams').set({ ...set, updated_at: new Date().toISOString() } as never).where('id', '=', teamId).execute()
  await logActivity({
    type: 'team.settings_updated',
    description: 'Changed the team\'s settings',
    subject: { type: 'Team', id: teamId },
    teamId,
    changes,
  })
  return (await teamSettings(teamId))!
}

/** Make a project the team's default when it has none, so the dashboard and new keys have one to open on. */
export async function offerDefaultProject(teamId: number, projectId: number): Promise<void> {
  await db.updateTable('teams').set({ default_project_id: projectId, updated_at: new Date().toISOString() } as never)
    .where('id', '=', teamId)
    .where('default_project_id', 'is', null)
    .execute()
}

/** Clear the default project when it is archived, so the dashboard never opens on one. */
export async function clearDefaultProject(teamId: number, projectId: number): Promise<void> {
  await db.updateTable('teams').set({ default_project_id: null, updated_at: new Date().toISOString() } as never)
    .where('id', '=', teamId)
    .where('default_project_id', '=', projectId)
    .execute()
}
