import { db } from '@stacksjs/database'
import { defineListener } from '@stacksjs/events'
import { log } from '@stacksjs/logging'
import { isUniqueViolation } from '@stacksjs/orm'
import Project from '../../Models/Project'
import { uniqueSlug } from '../../Support/projects'
import { requestProjectNamespace } from '../../Support/zigSearchPool'

/** The project a new account starts with: keys need one to belong to. */
export const DEFAULT_PROJECT_NAME = 'Default project'

/** The one team somebody owns: the personal one signing up made. Null when they own none or several, which is not a sign-up. */
export async function signUpTeam(userId: number): Promise<number | null> {
  const owned = await db.selectFrom('team_members')
    .select(['team_id'])
    .where('user_id', '=', userId)
    .where('role', '=', 'owner')
    .execute() as Array<{ team_id: number }>
  return owned.length === 1 ? Number(owned[0]!.team_id) : null
}

/**
 * A new account starts with a project: signing up creates the personal team
 * (config/auth.ts `registration.personalTeams`), and this gives that team its
 * first project and makes it the one the dashboard opens on, so the first
 * thing a new user can do is create a key in it. A team that already has a
 * project keeps what it has. Safe to run twice, at once too: the slug is
 * picked before looking for a project, so the later run finds one or loses
 * the slug to it.
 */
export async function ensureDefaultProject(userId: number): Promise<number | null> {
  const teamId = await signUpTeam(userId)
  if (teamId === null) {
    log.warn(`[projects] user ${userId} signed up without a team of their own; no default project was created`)
    return null
  }
  const slug = await uniqueSlug(teamId, DEFAULT_PROJECT_NAME)
  if (await Project.where('team_id', teamId).first())
    return teamId
  let project
  try {
    project = await Project.create({ name: DEFAULT_PROJECT_NAME, slug, team_id: teamId })
  }
  catch (error) {
    if (isUniqueViolation(error))
      return teamId
    throw error
  }
  await requestProjectNamespace(project)
  await db.updateTable('teams')
    .set({ default_project_id: Number(project.id) } as never)
    .where('id', '=', teamId)
    .where('default_project_id', 'is', null)
    .execute()
  return teamId
}

export default defineListener({
  listensTo: 'user:registered',
  async handle(event) {
    if (!event.id)
      return
    await ensureDefaultProject(Number(event.id))
  },
})
