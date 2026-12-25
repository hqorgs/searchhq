import { beforeAll, beforeEach, describe, expect, it } from 'bun:test'
import { cache } from '@stacksjs/cache'
import { featureTest } from '@stacksjs/testing'
import { refreshDatabase } from '@stacksjs/testing/database'
import { run } from '../../app/Billing/sql'
import { openIncident, publicIncidents, recordSearchOutage, updateIncident } from '../../app/Support/incidents'

const at = (time: string) => new Date(`2026-12-20T${time}:00.000Z`)

/** What the status page says went wrong. */
describe('incidents', () => {
  beforeAll(() => refreshDatabase(), 60_000)
  // Before each test: another file's health check may have left a failure counted.
  beforeEach(async () => {
    run('DELETE FROM incident_updates')
    run('DELETE FROM incidents')
    await cache.forget('incident:search:failed')
  })

  it('opens one after three failed checks in a row and ends it with the first that passes', async () => {
    for (const time of ['10:00', '10:01'])
      await recordSearchOutage(false, at(time))
    await recordSearchOutage(true, at('10:02'))
    for (const time of ['10:03', '10:04'])
      await recordSearchOutage(false, at(time))
    expect(await publicIncidents(90, at('10:05'))).toEqual([])
    for (const time of ['10:05', '10:06', '10:07'])
      await recordSearchOutage(false, at(time))
    const [open, ...others] = await publicIncidents(90, at('10:08'))
    expect(others).toEqual([])
    expect(open).toMatchObject({ title: 'Search is not answering', service: 'Search on the shared pool', started_at: at('10:03').toISOString(), resolved_at: null })
    await recordSearchOutage(true, at('10:13'))
    await recordSearchOutage(true, at('10:14'))
    const [ended] = await publicIncidents(90, at('10:15'))
    expect(ended!.resolved_at).toBe(at('10:13').toISOString())
    expect(ended!.updates.map(update => update.status)).toEqual(['resolved', 'investigating'])
    expect(ended!.updates[0]!.message).toContain('about 10 minutes')
  })

  it('leaves an operator\'s incident to the operator, and opens none beside it', async () => {
    const id = await openIncident({ title: 'Moving the pool', service: 'search', message: 'Searches fail for a few minutes.' }, at('11:00'))
    for (const time of ['11:01', '11:02', '11:03', '11:04'])
      await recordSearchOutage(false, at(time))
    await recordSearchOutage(true, at('11:05'))
    const incidents = await publicIncidents(90, at('11:06'))
    expect(incidents.map(incident => [incident.id, incident.resolved_at])).toEqual([[id, null]])
    expect(await updateIncident({ status: 'resolved', message: 'Done.' }, at('11:07'))).toBe(id)
    expect((await publicIncidents(90, at('11:08')))[0]!.resolved_at).toBe(at('11:07').toISOString())
    await expect(updateIncident({ status: 'monitoring', message: 'Nothing open.' })).rejects.toThrow('No incident is open')
  })

  it('refuses what the page could not show', async () => {
    await expect(openIncident({ title: '', message: 'x' })).rejects.toThrow('title')
    await expect(openIncident({ title: 'x', message: ' ' })).rejects.toThrow('message')
    await expect(openIncident({ title: 'x', message: 'x', service: 'mail' })).rejects.toThrow('service')
    await expect(openIncident({ title: 'x', message: 'x', status: 'fixed' })).rejects.toThrow('status')
    expect(run('SELECT id FROM incidents')).toEqual([])
    await openIncident({ title: 'One', message: 'x' })
    await openIncident({ title: 'Two', message: 'x' })
    await expect(updateIncident({ status: 'resolved', message: 'Which?' })).rejects.toThrow('More than one')
  })

  it('answers anyone, as JSON and as a feed', async () => {
    await openIncident({ title: 'Slow <searches> & more', service: 'search', message: 'We are "looking".' })
    const json = await featureTest().get('/api/health/incidents')
    expect(json.status).toBe(200)
    expect(json.headers.get('access-control-allow-origin')).toBe('*')
    expect(((await json.json()) as any).data).toMatchObject([{ title: 'Slow <searches> & more', resolved_at: null, updates: [{ status: 'investigating' }] }])
    const feed = await featureTest().get('/status.xml')
    expect(feed.status).toBe(200)
    expect(feed.headers.get('content-type')).toContain('application/rss+xml')
    const text = await feed.text()
    expect(text).toContain('Slow &lt;searches&gt; &amp; more: investigating')
    expect(text).not.toContain('<searches>')
  })
})
