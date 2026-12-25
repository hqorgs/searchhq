import { mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it, spyOn } from 'bun:test'
import { cache } from '@stacksjs/cache'
import { config } from '@stacksjs/config'
import { db, sqlDateTime } from '@stacksjs/database'
import { refreshDatabase } from '@stacksjs/testing/database'
import { oneAtATime } from '../../app/Support/oneAtATime'
import { clearOpsAlerts, listRecentOpsAlerts, resendOpsAlerts, sendOpsAlert, sendOpsAlertForSure } from '../../app/Support/opsAlerts'
import { checkServices } from '../../app/Support/serviceHealth'
import { poolDiskUse, pruneFailedJobs, reportCache, watch, watchFailedJobs, watchOffsiteBackup, watchPoolBackup, watchPoolDisk, watchRestoreDrill } from '../../app/Support/watch'

const dir = mkdtempSync(join(tmpdir(), 'searchhq-watch-'))
const subjects = () => listRecentOpsAlerts().map(alert => alert.subject).reverse()

describe('what operators are told', () => {
  beforeAll(() => refreshDatabase(), 60_000)
  beforeEach(async () => {
    clearOpsAlerts()
    await cache.clear()
  })
  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  it('says once that something fails, after a few checks, and once that it is over', async () => {
    const check = (ok: boolean) => watch({ name: 'thing', ok, category: 'pool', severity: 'critical', subject: 'The thing is down', message: 'x' })
    await check(false)
    await check(false)
    await check(true)
    expect(subjects()).toEqual([])
    for (let i = 0; i < 6; i++)
      await check(false)
    expect(subjects()).toEqual(['The thing is down'])
    await check(true)
    await check(true)
    expect(subjects()).toEqual(['The thing is down', 'Over: The thing is down'])
  })

  it('tries again until somebody was told', async () => {
    // With no address and no channel, nobody hears of it.
    const to = config.searchhq.ops.alertEmail
    config.searchhq.ops.alertEmail = ''
    const check = () => watch({ name: 'thing', ok: false, category: 'pool', severity: 'critical', subject: 'The thing is down', message: 'x' })
    try {
      for (let i = 0; i < 5; i++)
        await check()
      expect(subjects()).toHaveLength(3)
    }
    finally {
      config.searchhq.ops.alertEmail = to
    }
    await check()
    await check()
    expect(subjects()).toHaveLength(4)
  })

  it('keeps an alert nobody got, and sends it once somebody can', async () => {
    const to = config.searchhq.ops.alertEmail
    const lost = (subject: string) => sendOpsAlertForSure({ category: 'pool', severity: 'critical', subject, message: 'x' })
    config.searchhq.ops.alertEmail = ''
    try {
      await lost('First')
      await lost('Second')
      await resendOpsAlerts()
    }
    finally {
      config.searchhq.ops.alertEmail = to
    }
    clearOpsAlerts()
    await resendOpsAlerts()
    await resendOpsAlerts()
    expect(subjects()).toEqual(['First', 'Second'])
  })

  it('says that the cache is down without using it', async () => {
    const set = spyOn(cache, 'set').mockRejectedValue(new Error('ECONNREFUSED'))
    try {
      expect((await checkServices()).cache).toBe('unreachable')
      for (let i = 0; i < 5; i++)
        expect(await reportCache(false)).toBe(false)
      expect(subjects()).toEqual(['The cache is down'])
    }
    finally {
      set.mockRestore()
    }
    expect((await checkServices()).cache).toBe('ok')
    expect(await reportCache(true)).toBe(true)
  })

  it('warns as the search disk fills up', async () => {
    for (const use of [0.5, 0.72, 0.72, 0.72, 0.9, 0.9, 0.9])
      await watchPoolDisk(use)
    expect(subjects()).toEqual(['The search disk is over 70% full', 'The search disk is over 85% full'])
    expect(poolDiskUse(dir)).toBeGreaterThan(0)
    expect(poolDiskUse(join(dir, 'missing'))).toBeNull()
    expect(poolDiskUse('')).toBeNull()
  })

  it('notices a search backup that is missing or old', async () => {
    const stamp = join(dir, 'backup-ok')
    for (let i = 0; i < 3; i++)
      await watchPoolBackup(stamp)
    expect(subjects()).toEqual(['The search data has no recent backup'])
    writeFileSync(stamp, '')
    await watchPoolBackup(stamp)
    expect(subjects()).toHaveLength(2)
    const old = new Date(Date.now() - 27 * 3_600_000)
    utimesSync(stamp, old, old)
    for (let i = 0; i < 3; i++)
      await watchPoolBackup(stamp)
    expect(subjects()).toHaveLength(3)
  })

  it('says when no copy has left the server, apart from the copy on it', async () => {
    const local = join(dir, 'local-ok')
    writeFileSync(local, '')
    for (let i = 0; i < 3; i++) {
      await watchPoolBackup(local)
      await watchOffsiteBackup(join(dir, 'offsite-ok'))
    }
    expect(subjects()).toEqual(['No recent backup has left the server'])
    await watchOffsiteBackup('')
    expect(subjects()).toHaveLength(1)
  })

  it('says when the backup has not been restored as a test for over a week', async () => {
    const stamp = join(dir, 'restore-ok')
    writeFileSync(stamp, '')
    const checkAfter = async (days: number) => {
      const at = new Date(Date.now() - days * 86_400_000)
      utimesSync(stamp, at, at)
      for (let i = 0; i < 3; i++)
        await watchRestoreDrill(stamp)
    }
    await checkAfter(7.5)
    expect(subjects()).toEqual([])
    await checkAfter(8.5)
    expect(subjects()).toEqual(['The database backup has not been restored as a test for over a week'])
  })

  it('names the jobs that failed since the last look, never what they were given', async () => {
    const fail = (jobName: string, at = new Date()) => db.insertInto('failed_jobs').values({ uuid: crypto.randomUUID(), connection: 'database', queue: 'emails', payload: JSON.stringify({ jobName, payload: { to: 'ada@example.test' } }), exception: 'x', failed_at: sqlDateTime(at) }).execute()
    await fail('BeforeTheFirstLook')
    await watchFailedJobs()
    expect(subjects()).toEqual([])
    await fail('SendWelcomeEmail')
    await fail('SendWelcomeEmail')
    await watchFailedJobs()
    await watchFailedJobs()
    const [alert, ...rest] = listRecentOpsAlerts()
    expect(rest).toEqual([])
    expect(alert).toMatchObject({ subject: '2 background jobs failed', category: 'jobs' })
    expect(alert!.message).toContain('SendWelcomeEmail (emails)')
    expect(JSON.stringify(alert)).not.toContain('ada@')

    await fail('LongAgo', new Date(Date.now() - 31 * 86_400_000))
    pruneFailedJobs()
    expect(await db.selectFrom('failed_jobs').select(['id']).execute()).toHaveLength(3)
  })

  it('posts to Discord too, which works while mail does not', async () => {
    const bodies: string[] = []
    const post = spyOn(globalThis, 'fetch').mockImplementation((async (_url: unknown, init?: RequestInit) => {
      bodies.push(String(init?.body))
      return new Response(null, { status: 204 })
    }) as typeof fetch)
    const { discord } = config.notification.alerts as { discord: { webhookUrl: string } }
    const ops = config.searchhq.ops as { alertEmail: string }
    const before = [discord.webhookUrl, ops.alertEmail] as const
    discord.webhookUrl = 'https://discord.com/api/webhooks/1/test'
    ops.alertEmail = ''
    try {
      expect((await sendOpsAlert({ category: 'pool', severity: 'critical', subject: 'Search is down', message: 'unreachable' })).delivered).toBe(true)
      expect(bodies.join()).toContain('Search is down')
    }
    finally {
      [discord.webhookUrl, ops.alertEmail] = before
      post.mockRestore()
    }
  })

  it('never runs a job beside itself', async () => {
    let running = 0
    let most = 0
    let runs = 0
    const work = async () => {
      most = Math.max(most, ++running)
      await Bun.sleep(20)
      running--
      runs++
    }
    await Promise.all([1, 2, 3].map(() => oneAtATime('Slow', 60, work)))
    expect([most, runs]).toEqual([1, 1])
    await oneAtATime('Slow', 60, work)
    expect(runs).toBe(2)
    await expect(oneAtATime('Slow', 60, () => Promise.reject(new Error('no')))).rejects.toThrow('no')
    await oneAtATime('Slow', 60, work)
    expect(runs).toBe(3)
  })
})
