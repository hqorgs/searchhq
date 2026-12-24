import { beforeAll, describe, expect, it } from 'bun:test'
import { checkSuppressionFor, suppress } from '@stacksjs/email'
import { actingAs } from '@stacksjs/testing'
import { refreshDatabase } from '@stacksjs/testing/database'
import { owner } from '../fixtures/accounts'

beforeAll(() => refreshDatabase())

describe('addresses that must not be mailed', () => {
  it('remembers an unsubscribe, whatever the case of the address', async () => {
    expect(await checkSuppressionFor('gone@example.test', 'transactional')).toBeNull()
    await suppress('Gone@example.test', 'unsubscribe', 'asked to stop')
    expect(await checkSuppressionFor('gone@example.test', 'transactional')).toBe('unsubscribe')
  })

  it('does not list them to customers', async () => {
    const { user } = await owner('Nosy')
    expect((await actingAs(user).get('/api/email-suppressions')).status).toBe(404)
  })
})
