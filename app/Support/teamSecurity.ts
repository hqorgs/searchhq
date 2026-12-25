import { secondFactors } from '@stacksjs/auth/mfa'
import { HttpError } from '@stacksjs/error-handling'
import { run } from '../Billing/sql'

/**
 * A team can ask that everyone in it signs in with a second factor. Somebody
 * without one stays a member and reaches nothing of the team until they have
 * set it up under Account. API keys are the team's, not a person's, and keep
 * working.
 */

/** Read from either database: SQLite keeps a boolean as 0 or 1. */
const isOn = (value: unknown): boolean => value === true || Number(value) === 1

export function teamRequiresTwoFactor(teamId: number): boolean {
  const [team] = run('SELECT requires_two_factor FROM teams WHERE id = ?', [teamId])
  return isOn(team?.requires_two_factor)
}

/** Whether this person signs in with a code as well as their password. */
export async function hasTwoFactor(userId: number): Promise<boolean> {
  // Not a passkey: signing in with a password would skip it.
  return (await secondFactors(userId)).totp
}

/** Whether the team waits for this member to set up a second factor. */
export async function awaitsTwoFactor(teamId: number, userId: number): Promise<boolean> {
  return teamRequiresTwoFactor(teamId) && !await hasTwoFactor(userId)
}

/** Refuse a member the team waits for. Says nothing to somebody who is not in the team: other checks refuse them. */
export async function requireTwoFactorOfMember(teamId: number, userId: number): Promise<void> {
  if (!run('SELECT id FROM team_members WHERE team_id = ? AND user_id = ? AND status = ?', [teamId, userId, 'active']).length)
    return
  if (await awaitsTwoFactor(teamId, userId))
    throw new HttpError(403, 'This team asks everyone to sign in with two-factor authentication. Set it up under Account to go on.', { twoFactorRequired: true })
}

/** The active members who have not set up a second factor, by name. */
export function membersWithoutTwoFactor(teamId: number): string[] {
  return run('SELECT u.name, u.email, u.two_factor_enabled FROM team_members m JOIN users u ON u.id = m.user_id WHERE m.team_id = ? AND m.status = ? ORDER BY u.name', [teamId, 'active'])
    .filter(person => !isOn(person.two_factor_enabled))
    .map(person => String(person.name || person.email))
}
