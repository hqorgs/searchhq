import { config } from '@stacksjs/config'
import { db } from '@stacksjs/database'

const { default: User } = await import('@stacksjs/defaults/app/Models/User.ts' as string) as { default: any }
const { default: TeamMember } = await import('@stacksjs/defaults/app/Models/TeamMember.ts' as string) as { default: any }
const { default: Team } = await import('../../app/Models/Team.ts' as string) as { default: any }

export { Team, TeamMember, User }

export type Role = 'owner' | 'admin' | 'billing' | 'member' | 'viewer'
export const ROLES: Role[] = ['owner', 'admin', 'billing', 'member', 'viewer']

export interface Person { id: number, email: string }

let seq = 0

/** A user with a verified email address, as creating keys needs. */
export async function person(name: string): Promise<Person> {
  seq += 1
  const email = `${name.toLowerCase().replace(/\W+/g, '.')}.${seq}@example.test`
  const user = await User.create({ name, email, password: 'correct horse battery staple' })
  await db.updateTable('users').set({ email_verified_at: new Date().toISOString() } as never).where('id', '=', Number(user.id)).execute()
  return { id: Number(user.id), email }
}

/** A team owned by a new person called `name`. */
export async function owner(name: string, teamName = `${name} Co`): Promise<{ user: Person, teamId: number }> {
  const user = await person(name)
  const team = await Team.create({ name: teamName })
  await TeamMember.create({ team_id: team.id, user_id: user.id, role: 'owner', status: 'active' })
  return { user, teamId: Number(team.id) }
}

/** A team with one person in each role. */
export async function teamWithRoles(teamName: string): Promise<{ id: number, people: Record<Role, Person> }> {
  const team = await Team.create({ name: teamName })
  const people = {} as Record<Role, Person>
  for (const role of ROLES) {
    people[role] = await person(`${role} of ${teamName}`)
    await TeamMember.create({ team_id: team.id, user_id: people[role].id, role, status: 'active' })
  }
  return { id: Number(team.id), people }
}

/** Lift the Free plan's project limit for a file whose tests share one team. Returns what puts it back. */
export function allowManyProjects(): () => void {
  const free = config.searchhq.pool.tiers.free as { maxProjects: number }
  const { maxProjects } = free
  free.maxProjects = 1000
  return () => {
    free.maxProjects = maxProjects
  }
}
