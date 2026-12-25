/**
 * Shared project rules: slugs, and loading a project only through the
 * requester's team, so no action can reach another team's project.
 */

import type { TeamAuthRequest } from '@stacksjs/auth'
import { resolveAuthenticatedTeamId } from '@stacksjs/auth'
import { HttpError } from '@stacksjs/error-handling'
import { isUniqueViolation } from '@stacksjs/orm'
import { slugify } from '@stacksjs/strings'
import Project from '../Models/Project'
import { managementKeyOf } from './managementKeys'
import { planSpec } from './plans'
import { resolveTeamPlanTier } from './pool/namespaces'

/**
 * URL-safe slug from a project name, at most 100 characters: letters, digits
 * and hyphens only. `strict` matters: without it `slugify` keeps `!`, `*`,
 * `(`, `'`, `:` and `@`, which a slug in a URL or a namespace name cannot hold.
 */
export function projectSlug(name: string): string {
  return slugify(name, { strict: true, lower: true }).slice(0, 100).replace(/-+$/, '') || 'project'
}

/**
 * The team this request acts on: the one the person has selected. A dashboard
 * page also names the team it was loaded for (`X-Team-Id`, SettingsApi.ts) on
 * every write. If another tab has switched teams since, the write is refused:
 * the change was meant for the team on the page. A management key acts on its own team.
 */
export async function requireTeamId(request: TeamAuthRequest & { headers?: Headers }): Promise<number> {
  const teamId = managementKeyOf(request)?.teamId ?? await resolveAuthenticatedTeamId(request)
  if (!teamId)
    throw new HttpError(403, 'You must belong to a team to manage projects.')
  const expected = request.headers?.get('x-team-id')
  if (expected && Number(expected) !== teamId)
    throw new HttpError(409, 'You switched to another team in a different tab, so nothing was changed. Reload this page to continue.')
  return teamId
}

/** A project of the requester's team by uuid, or 404 (never 403, so ids of other teams' projects are not confirmed). */
export async function findTeamProject(request: TeamAuthRequest, uuid: string) {
  const teamId = await requireTeamId(request)
  const project = await Project.where('uuid', uuid).where('team_id', teamId).first()
  if (!project)
    throw new HttpError(404, 'Project not found.')
  return project
}

/** A slug not yet used by another project of the team: `name`, `name-2`, `name-3`, ... */
export async function uniqueSlug(teamId: number, name: string, exceptId?: number): Promise<string> {
  const base = projectSlug(name)
  for (let n = 1; ; n++) {
    const candidate = n === 1 ? base : `${base.slice(0, 96)}-${n}`
    const clash = await Project.where('team_id', teamId).where('slug', candidate).first()
    if (!clash || clash.id === exceptId)
      return candidate
  }
}

/**
 * Save something under the slug `pick` finds free. Two requests can find the
 * same one free; the database lets one of them have it, and the other picks again.
 */
export async function withUniqueSlug<T>(pick: () => Promise<string>, save: (slug: string) => T | Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await save(await pick())
    }
    catch (error) {
      if (attempt === 5 || !isUniqueViolation(error))
        throw error
    }
  }
}

/**
 * Refuses a project past the plan's `maxProjects`; archived ones do not count.
 * With `madeId`, a project just made: two requests at once can both see room
 * for one more, so the one past the limit is taken back again.
 */
export async function requireRoomForProject(teamId: number, madeId?: number): Promise<void> {
  const tier = await resolveTeamPlanTier(teamId)
  const { maxProjects } = planSpec(tier)
  if (maxProjects === 0)
    return
  const active = Project.where('team_id', teamId).whereNull('archived_at')
  const counted = madeId === undefined ? await active.count() + 1 : await active.where('id', '<=', madeId).count()
  if (counted <= maxProjects)
    return
  if (madeId !== undefined)
    await Project.delete(madeId)
  throw new HttpError(402, `Your plan has room for ${maxProjects} projects. Archive one you no longer need, or change your plan.`)
}
