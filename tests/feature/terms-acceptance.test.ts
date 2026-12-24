import { beforeEach, describe, expect, it } from 'bun:test'
import { db } from '@stacksjs/database'
import { refreshDatabase } from '@stacksjs/testing/database'
import listener from '../../app/Listeners/Accounts/RecordTermsAcceptance'
import firstProject from '../../app/Listeners/Projects/CreateDefaultProject'
import Project from '../../app/Models/Project'
import { owner } from '../fixtures/accounts'

describe('agreeing to the terms', () => {
  beforeEach(() => refreshDatabase())

  const filed = () => db.selectFrom('activities').where('type', '=', 'account.terms_accepted').selectAll().execute() as Promise<any[]>

  it('files which version a new account agreed to, and when', async () => {
    const account = await owner('Ada')
    await listener.handle({ id: account.user.id, termsVersion: '2026-12-23', termsAcceptedAt: '2026-12-23T10:00:00.000Z' } as never)
    const rows = await filed()
    expect(rows).toHaveLength(1)
    expect(Number(rows[0].team_id)).toBe(account.teamId)
    expect(JSON.parse(rows[0].properties)).toEqual({ version: '2026-12-23', accepted_at: '2026-12-23T10:00:00.000Z' })
  })

  it('files it when signing up also makes the first project', async () => {
    const { user, teamId } = await owner('Ada')
    const event = { id: user.id, termsVersion: '2026-12-23', termsAcceptedAt: '2026-12-23T10:00:00.000Z' } as never
    await Promise.all([listener.handle(event), firstProject.handle(event)])
    expect(await filed()).toHaveLength(1)
    expect(await Project.where('team_id', teamId).get()).toHaveLength(1)
  })

  it('files nothing for an account made without them', async () => {
    const account = await owner('Ada')
    await listener.handle({ id: account.user.id } as never)
    expect(await filed()).toHaveLength(0)
  })
})
