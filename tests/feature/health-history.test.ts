import { afterEach, beforeAll, describe, expect, it } from 'bun:test'
import { featureTest } from '@stacksjs/testing'
import { refreshDatabase } from '@stacksjs/testing/database'
import RecordServiceHealth from '../../app/Jobs/RecordServiceHealth'
import { healthHistory, recordChecks } from '../../app/Support/serviceHealth'
import { configurePoolRuntime } from '../../app/Support/zigSearchPool'
import { run } from '../../app/Billing/sql'

const WORKS = { database: 'ok', search: 'ok', cache: 'ok' } as const
const NO_SEARCH = { database: 'ok', search: 'unreachable', cache: 'ok' } as const
const at = (time: string) => new Date(`2026-12-${time}Z`)

describe('the history of the health checks', () => {
  beforeAll(() => refreshDatabase(), 60_000)
  afterEach(() => {
    configurePoolRuntime(null)
    run('DELETE FROM health_days')
  })

  it('counts passed, failed and missed minutes from the first check on', async () => {
    recordChecks(WORKS, at('20T23:57:10'))
    recordChecks(NO_SEARCH, at('20T23:58:10'))
    // Nothing at 23:59, nor on the whole day after.
    recordChecks(WORKS, at('22T00:00:05'))
    recordChecks(WORKS, at('22T00:01:05'))

    const history = await healthHistory(90, at('22T00:03:00'))
    expect(history.search).toEqual([
      { day: '2026-12-20', passed: 1, failed: 1, missed: 1 },
      { day: '2026-12-21', passed: 0, failed: 0, missed: 1440 },
      { day: '2026-12-22', passed: 2, failed: 0, missed: 1 },
    ])
    expect(history.database[0]).toEqual({ day: '2026-12-20', passed: 2, failed: 0, missed: 1 })
  })

  it('counts a minute once, however many jobs waited for it', async () => {
    for (const second of ['01', '02', '59'])
      recordChecks(WORKS, at(`20T10:00:${second}`))
    expect((await healthHistory(90, at('20T10:01:00'))).database).toEqual([{ day: '2026-12-20', passed: 1, failed: 0, missed: 0 }])
  })

  it('shows only the days asked for, all of them due in full', async () => {
    recordChecks(WORKS, at('01T12:00:00'))
    recordChecks(WORKS, at('20T00:00:00'))
    const { database } = await healthHistory(3, at('20T00:01:00'))
    expect(database.map(day => [day.day, day.missed])).toEqual([['2026-12-18', 1440], ['2026-12-19', 1440], ['2026-12-20', 0]])
  })

  it('counts no search as failed before there is an engine', async () => {
    recordChecks({ database: 'ok', search: 'not_configured', cache: 'ok' }, at('20T10:00:00'))
    recordChecks(WORKS, at('20T10:01:00'))
    const history = await healthHistory(90, at('20T10:02:00'))
    expect(history.database).toEqual([{ day: '2026-12-20', passed: 2, failed: 0, missed: 0 }])
    expect(history.search).toEqual([{ day: '2026-12-20', passed: 1, failed: 0, missed: 0 }])
  })

  it('is recorded by the job and public', async () => {
    configurePoolRuntime({ url: 'http://127.0.0.1:9', adminKey: 'unreachable' })
    await (RecordServiceHealth.handle as () => Promise<void>)()
    const res = await featureTest().get('/api/health/history')
    expect(res.status).toBe(200)
    const { data } = await res.json<{ data: Record<string, Array<{ passed: number, failed: number }>> }>()
    expect(data.database!.at(-1)).toMatchObject({ passed: 1, failed: 0 })
    expect(data.search!.at(-1)).toMatchObject({ passed: 0, failed: 1 })
  })
})
