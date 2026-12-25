import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'bun:test'
import { db, sqlDateTime } from '@stacksjs/database'
import { configureWebhooks, deliverWebhook, disableWebhookEndpoint, resetWebhooks } from '@stacksjs/notifications/webhooks'
import { resetRateLimiters } from '@stacksjs/router'
import { actingAs, mailFake, restoreMail } from '@stacksjs/testing'
import { refreshDatabase } from '@stacksjs/testing/database'
import { announceDisabledWebhooks, dispatchAuditWebhooks } from '../../app/Audit/webhooks'
import { ensureTeamBilling, getTierSpec } from '../../app/Billing/billing'
import SendUsageNotice from '../../app/Jobs/SendUsageNotice'
import { responseMessage } from '../../resources/components/SettingsApi'
import { docPages } from '../../resources/data/docs'
import { owner } from '../fixtures/accounts'
import { importSample } from '../fixtures/samples'

type Owner = Awaited<ReturnType<typeof owner>>
interface Received { path: string, headers: Headers, raw: string, body: any }

/** Audit entries on their way to an address a customer runs, over a real connection. */
describe('audit webhooks', () => {
  let queued: string[] = []
  let received: Received[] = []
  let answer = 200
  const receiver = Bun.serve({
    port: 0,
    hostname: '127.0.0.1',
    async fetch(request) {
      const raw = await request.text()
      received.push({ path: new URL(request.url).pathname, headers: request.headers, raw, body: JSON.parse(raw) })
      return new Response('thanks', { status: answer })
    },
  })
  const at = (path: string) => `http://127.0.0.1:${receiver.port}${path}`
  const api = '/api/audit-log/webhooks'
  const json = async (response: { json: () => Promise<unknown> }) => (await response.json()) as any

  /** The check the docs tell customers to use. */
  async function documentedCheck(): Promise<(rawBody: string, signature: string, secret: string) => boolean> {
    const code = docPages.find(page => page.slug === 'audit-log')!.sections.map(section => section.code ?? '').find(sample => sample.includes('isFromSearchHQ'))!
    return (await importSample(code)).isFromSearchHQ!
  }

  /** An entry old enough to be sent. */
  async function entry(team: Owner, description: string): Promise<void> {
    await db.insertInto('activities').values({ type: 'project.updated', description, subject_type: 'Project', subject_id: 1, team_id: team.teamId, user_id: team.user.id, created_at: sqlDateTime(new Date(Date.now() - 60_000)) }).execute()
  }

  /** What the scheduler and then the queue worker do. */
  async function run(): Promise<string[]> {
    received = []
    queued = []
    await dispatchAuditWebhooks()
    for (const id of queued.splice(0))
      await deliverWebhook(id)
    return received.map(message => message.body.data.description)
  }

  beforeAll(() => refreshDatabase(), 60_000)
  beforeAll(() => mailFake())
  beforeEach(async () => {
    // Every team with an address is served, and an entry left by the test before may only now be old enough.
    await db.deleteFrom('outbound_webhook_deliveries').execute()
    await db.deleteFrom('outbound_webhook_endpoints').execute()
    resetRateLimiters()
    answer = 200
    configureWebhooks({ enqueue: async id => void queued.push(id), outbound: { allowHttp: true, allowPrivate: true } })
  })
  afterAll(() => {
    resetWebhooks()
    restoreMail()
    receiver.stop(true)
  })

  it('sends each new entry once, in order and signed', async () => {
    const team = await owner('Hooked')
    await entry(team, 'before the webhook')
    const added = await actingAs(team.user).post(api, { url: at('/audit') })
    expect(added.status).toBe(201)
    const { data } = await json(added)
    expect(data).toMatchObject({ url: at('/audit'), status: 'active', deliveries: [] })
    await entry(team, 'first')
    await entry(team, 'second')

    expect(await run()).toEqual(['first', 'second'])
    const [message] = received
    expect(message!.body).toMatchObject({ type: 'audit.entry', data: { action: 'project.updated', actor: { user_id: team.user.id, name: 'Hooked' } } })
    const check = await documentedCheck()
    const signature = message!.headers.get('x-signature')!
    expect(check(message!.raw, signature, data.secret)).toBe(true)
    expect(check(`${message!.raw} `, signature, data.secret)).toBe(false)
    expect(check(message!.raw, signature, 'another secret')).toBe(false)
    expect(check(message!.raw, signature.replace(/t=\d+/, 't=1'), data.secret)).toBe(false)
    expect(await run()).toEqual([])

    const listed = await (await actingAs(team.user).get(api)).text()
    expect(listed).toContain('"status":"succeeded"')
    expect(listed).not.toContain(data.secret)
    expect(listed).not.toContain('thanks')
  })

  it('keeps entries while the address is switched off', async () => {
    const team = await owner('Paused')
    const { data } = await json(await actingAs(team.user).post(api, { url: at('/paused') }))
    await disableWebhookEndpoint(data.id)
    await entry(team, 'while off')
    expect(await run()).toEqual([])
    expect((await actingAs(team.user).post(`${api}/${data.id}/resume`, {})).status).toBe(200)
    expect(await run()).toEqual(['while off'])
  })

  it('tries again after a failure', async () => {
    const team = await owner('Flaky')
    await actingAs(team.user).post(api, { url: at('/flaky') })
    await entry(team, 'retried')
    answer = 500
    expect(await run()).toEqual(['retried'])
    expect(queued).toHaveLength(1)
    answer = 200
    received = []
    expect(await deliverWebhook(queued[0]!)).toMatchObject({ outcome: 'succeeded' })
    expect(received).toHaveLength(1)
  })

  it('sends what was lost in an outage once the address is switched on again, each once', async () => {
    const team = await owner('Outage')
    const { data } = await json(await actingAs(team.user).post(api, { url: at('/outage') }))
    const names = Array.from({ length: 40 }, (_, at) => `entry ${String(at).padStart(2, '0')}`)
    for (const name of names)
      await entry(team, name)
    answer = 500
    await run()
    // The retries come due while it is off.
    for (const id of queued.splice(0))
      await deliverWebhook(id)
    expect((await json(await actingAs(team.user).get(api))).data[0].status).toBe('disabled')
    answer = 200
    const resume = async () => {
      expect((await actingAs(team.user).post(`${api}/${data.id}/resume`, {})).status).toBe(200)
      return (await run()).filter(name => name.startsWith('entry')).sort()
    }
    // Queued by the switch, before `run` empties the list.
    received = []
    expect((await actingAs(team.user).post(`${api}/${data.id}/resume`, {})).status).toBe(200)
    for (const id of queued.splice(0))
      await deliverWebhook(id)
    expect(received.map(message => message.body.data.description).sort()).toEqual(names)
    expect(await resume()).toEqual([])
    expect(queued).toEqual([])
  })

  it('sends only what an address asks for, and audit entries only from when it asks', async () => {
    const team = await owner('Choosy')
    const refuse = async (events: unknown) => expect((await actingAs(team.user).post(api, { url: at('/choosy'), events })).status).toBe(422)
    await refuse([])
    await refuse(['made.up'])
    await refuse('audit.entry')
    const { data } = await json(await actingAs(team.user).post(api, { url: at('/choosy'), events: ['invoice.closed', 'usage.limit'] }))
    expect(data.events).toEqual(['usage.limit', 'invoice.closed'])
    await entry(team, 'not asked for')
    expect(await run()).toEqual([])

    const change = (events: unknown) => actingAs(team.user).patch(`${api}/${data.id}`, { events })
    expect((await change([])).status).toBe(422)
    expect((await actingAs(team.user).patch(`${api}/${data.id}`, {})).status).toBe(422)
    expect((await json(await change(['audit.entry']))).data).toMatchObject({ url: at('/choosy'), events: ['audit.entry'] })
    await entry(team, 'asked for')
    expect((await run()).filter(name => name.includes('asked for'))).toEqual(['asked for'])
    const other = await owner('Elsewhere')
    expect((await actingAs(other.user).patch(`${api}/${data.id}`, { events: ['audit.entry'] })).status).toBe(404)
  })

  it('keeps entries for an address that is off while another one gets something else', async () => {
    const team = await owner('Split')
    const { data } = await json(await actingAs(team.user).post(api, { url: at('/entries') }))
    await actingAs(team.user).post(api, { url: at('/invoices'), events: ['invoice.closed'] })
    await run()
    await disableWebhookEndpoint(data.id)
    await entry(team, 'waited')
    expect(await run()).toEqual([])
    await actingAs(team.user).post(`${api}/${data.id}/resume`, {})
    expect(await run()).toContain('waited')
  })

  it('tells of a limit once for each notice, and of each closed invoice once', async () => {
    const team = await owner('Limited')
    await actingAs(team.user).post(api, { url: at('/limits'), events: ['usage.limit', 'invoice.closed'] })
    const send = async () => {
      received = []
      for (const id of queued.splice(0))
        await deliverWebhook(id)
      return received.map(message => message.body)
    }
    queued = []
    const billing = await ensureTeamBilling(team.teamId)
    await billing.update({ monthlySearches: getTierSpec('free').includedSearches })
    const notice = { teamId: team.teamId, percent: 100, notice: crypto.randomUUID() }
    // Run twice, as after a mail service that was down.
    await (SendUsageNotice.handle as (payload: unknown) => Promise<unknown>)(notice)
    await (SendUsageNotice.handle as (payload: unknown) => Promise<unknown>)(notice)
    expect(await send()).toMatchObject([{ type: 'usage.limit', data: { percent: 100, limit: 'searches', reached: true, searches: getTierSpec('free').includedSearches } }])

    const later = new Date(new Date(String(billing.periodEnd)).getTime() + 60_000)
    await Promise.all([ensureTeamBilling(team.teamId, later), ensureTeamBilling(team.teamId, later)])
    const invoices = await send()
    expect(invoices).toHaveLength(1)
    expect(invoices[0]).toMatchObject({ type: 'invoice.closed', data: { id: `inv_${team.teamId}_${String(billing.periodStart).slice(0, 7)}`, currency: 'usd', total_cents: 0 } })
  })

  it('refuses addresses inside the network, and a fourth one', async () => {
    const team = await owner('Careful')
    resetWebhooks()
    for (const url of ['', 'nonsense', 'http://example.com/hook', 'https://127.0.0.1/hook', 'https://169.254.169.254/latest', 'https://localhost/hook'])
      expect((await actingAs(team.user).post(api, { url })).status, url).toBe(422)
    const refused = await actingAs(team.user).post(api, { url: 'https://127.0.0.1/hook' })
    expect(responseMessage(await json(refused), '')).toBe('That URL cannot receive webhooks: The URL points at a private or local address.')

    configureWebhooks({ outbound: { allowHttp: true, allowPrivate: true } })
    for (const path of ['/1', '/2', '/3'])
      expect((await actingAs(team.user).post(api, { url: at(path) })).status).toBe(201)
    expect((await actingAs(team.user).post(api, { url: at('/3') })).status).toBe(422)
    expect((await json(await actingAs(team.user).get(api))).data).toHaveLength(3)
  })

  it('serves the other teams when one of them has a broken address', async () => {
    const [broken, fine] = [await owner('Broken'), await owner('Fine')]
    const { data } = await json(await actingAs(broken.user).post(api, { url: at('/broken') }))
    await actingAs(fine.user).post(api, { url: at('/fine') })
    await entry(broken, 'stuck')
    await entry(fine, 'goes out')
    const enqueue = async (id: string) => {
      const [row] = await db.selectFrom('outbound_webhook_deliveries').select(['endpoint_id']).where('id', '=', id).execute() as Array<{ endpoint_id: string }>
      if (row?.endpoint_id === data.id)
        throw new Error('no room')
      queued.push(id)
    }
    configureWebhooks({ enqueue, outbound: { allowHttp: true, allowPrivate: true } })
    expect(await run()).toEqual(['goes out'])
  })

  it('tells a team once that an address was switched off for failing', async () => {
    const team = await owner('Told')
    const { data } = await json(await actingAs(team.user).post(api, { url: at('/gone') }))
    await disableWebhookEndpoint(data.id)
    expect(await announceDisabledWebhooks()).toBe(0)
    await db.updateTable('outbound_webhook_endpoints').set({ failure_count: 20 } as never).where('id', '=', data.id).execute()
    expect(await announceDisabledWebhooks()).toBe(1)
    expect(await announceDisabledWebhooks()).toBe(0)
  })

  it('belongs to one team, and its changes are in the audit log', async () => {
    const [team, other] = [await owner('Mine'), await owner('Theirs')]
    const { data } = await json(await actingAs(team.user).post(api, { url: at('/mine?token=receiver-secret') }))
    for (const path of ['rotate', 'resume', 'test'])
      expect((await actingAs(other.user).post(`${api}/${data.id}/${path}`, {})).status, path).toBe(404)
    expect((await actingAs(other.user).delete(`${api}/${data.id}`)).status).toBe(404)
    expect((await json(await actingAs(other.user).get(api))).data).toEqual([])

    const rotated = await json(await actingAs(team.user).post(`${api}/${data.id}/rotate`, {}))
    expect(rotated.data.secret).not.toBe(data.secret)
    expect((await actingAs(team.user).delete(`${api}/${data.id}`)).status).toBe(200)
    const log = await (await actingAs(team.user).get('/api/audit-log?action=team.*')).text()
    for (const action of ['team.webhook_added', 'team.webhook_secret_rotated', 'team.webhook_removed'])
      expect(log).toContain(action)
    expect(log).not.toContain('receiver-secret')
  })
})
