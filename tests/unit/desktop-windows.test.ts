import type { NativeScreen } from '@stacksjs/stx/native/testing'
import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { compileNativeBundle } from '@stacksjs/stx/native'
import { mountNativeScreen, status } from '@stacksjs/stx/native/testing'

const ROOT = path.join(import.meta.dir, '../..')
const SESSION = { 'searchhq.session': JSON.stringify({ token: 'old-token', refreshToken: 'refresh-1', email: 'ada@example.test' }) }

const OVERVIEW = {
  team: 'Ada Co',
  checkedAt: '2026-12-23T10:32:00.000Z',
  projects: 2,
  clusters: [{ id: 'c1', name: 'Shop', region: 'nbg1', size: 's-2vcpu-4gb', hostname: 'shop.example.test', status: 'planned' }],
  usage: { searches: 12_345, includedSearches: 100_000, limitPercent: 12, plan: 'Growth', dedicatedHourlyCents: 0 },
  alerts: [] as Array<{ id: string, severity: string, subject: string, message: string }>,
}

let code = ''
let work = ''

beforeAll(async () => {
  work = fs.mkdtempSync(path.join(os.tmpdir(), 'searchhq-native-'))
  const screens = Object.fromEntries(['Main', 'Settings', 'Tray'].map(name => [name, path.join(ROOT, `resources/native/${name}.stx`)]))
  const compiled = await compileNativeBundle({ screens, initialScreen: 'Main', outFile: path.join(work, 'native-screen.js'), root: ROOT })
  // The framework's browser-only <style> and <script> are left out of every screen.
  const problems = ((compiled as { diagnostics?: Array<{ message: string }> }).diagnostics ?? []).filter(d => !/^dropped-subtree: (?:style|script)$/.test(d.message))
  expect(problems).toEqual([])
  code = fs.readFileSync(compiled.outFile!, 'utf8')
}, 60_000)

afterAll(() => fs.rmSync(work, { recursive: true, force: true }))

type Answers = Record<string, (init: { body?: any, headers?: Record<string, string> }) => unknown>

function open(screen: 'Main' | 'Settings' | 'Tray', answers: Answers, options: { signedIn?: boolean, desktop?: Record<string, unknown> } = {}): NativeScreen {
  return mountNativeScreen(code, screen, {
    platform: 'macos',
    appURL: 'https://searchhq.test',
    appVersion: '',
    appBuild: '',
    keychain: options.signedIn === false ? {} : { ...SESSION },
    ...(options.desktop ? { craft: { desktop: options.desktop } } : {}),
    api: (url, init) => {
      const at = url.replace('https://searchhq.test', '')
      if (at === '/api/csrf-token')
        return { token: 'csrf' }
      return answers[`${init.method ?? 'GET'} ${at}`]?.(init) ?? status(404, { message: `no answer for ${at}` })
    },
  })
}

const shows = (screen: NativeScreen, text: string) => screen.texts().some(t => t.includes(text))
const overview = (changes: Partial<typeof OVERVIEW> = {}): Answers => ({ 'GET /api/desktop/overview': () => ({ data: { ...OVERVIEW, ...changes } }) })

describe('the main window', () => {
  it('shows the team the server answered for', async () => {
    const screen = open('Main', overview())
    await screen.waitFor(() => shows(screen, 'No open alerts'), 'the headline')
    expect(shows(screen, 'Ada Co')).toBe(true)
    expect(shows(screen, 'Shop (Planned, not running)')).toBe(true)
    screen.press(screen.byTestID('nav-usage')!)
    await screen.waitFor(() => shows(screen, '12,345'), 'the search count')
    expect(shows(screen, '$0.00 per hour')).toBe(true)
  })

  it('claims nothing when the server cannot be read', async () => {
    const screen = open('Main', { 'GET /api/desktop/overview': () => status(500, {}) })
    await screen.waitFor(() => shows(screen, 'Status unknown'), 'the unknown state')
    expect(shows(screen, 'No open alerts')).toBe(false)
    expect(shows(screen, 'answered with an error (500)')).toBe(true)
  })

  it('dates the numbers it still shows after a failed refresh', async () => {
    let fail = false
    const screen = open('Main', { 'GET /api/desktop/overview': () => fail ? status(503, {}) : { data: OVERVIEW } })
    await screen.waitFor(() => shows(screen, 'Updated at'), 'the first load')
    fail = true
    screen.press(screen.byTestID('refresh')!)
    await screen.waitFor(() => shows(screen, 'These numbers are from'), 'the stale note')
    expect(shows(screen, 'Status unknown')).toBe(true)
  })

  it('puts an open alert in the headline', async () => {
    const screen = open('Main', overview({ alerts: [{ id: 'a', severity: 'critical', subject: 'Search limit reached', message: 'Raise it.' }] }))
    await screen.waitFor(() => shows(screen, 'Needs attention'), 'the alert headline')
  })

  it('signs in with a password and a two-factor code, and keeps the session in the Keychain', async () => {
    const sent: unknown[] = []
    const screen = open('Main', {
      ...overview(),
      'POST /login': ({ body }) => { sent.push(body); return { requires_two_factor: true, challenge_token: 'ch' } },
      'POST /verify-two-factor-login': ({ body }) => { sent.push(body); return { token: 'new-token', refresh_token: 'r', user: { email: 'ada@example.test' } } },
    }, { signedIn: false })
    await screen.waitFor(() => Boolean(screen.byTestID('email')), 'the sign-in form')
    screen.type(screen.byTestID('email')!, 'ada@example.test')
    screen.type(screen.byTestID('password')!, 'test password')
    screen.press(screen.byTestID('sign-in-submit')!)
    await screen.waitFor(() => Boolean(screen.byTestID('code')), 'the code field')
    screen.type(screen.byTestID('code')!, '123456')
    screen.press(screen.byTestID('sign-in-submit')!)
    await screen.waitFor(() => shows(screen, 'No open alerts'), 'the overview')
    expect(sent.map(body => typeof body === 'string' ? JSON.parse(body) : body)).toEqual([
      { email: 'ada@example.test', password: 'test password' },
      { challenge_token: 'ch', code: '123456' },
    ])
    expect(screen.secureStorage['searchhq.session']).toContain('new-token')
  })

  it('says why a sign-in was refused', async () => {
    const screen = open('Main', { 'POST /login': () => status(401, { message: 'Incorrect email or password' }) }, { signedIn: false })
    await screen.waitFor(() => Boolean(screen.byTestID('email')), 'the sign-in form')
    screen.type(screen.byTestID('email')!, 'ada@example.test')
    screen.type(screen.byTestID('password')!, 'wrong')
    screen.press(screen.byTestID('sign-in-submit')!)
    await screen.waitFor(() => shows(screen, 'Incorrect email or password'), 'the refusal')
  })

  it('renews an expired session once and carries on', async () => {
    let renewals = 0
    const screen = open('Main', {
      'GET /api/desktop/overview': ({ headers }) => headers?.Authorization === 'Bearer new-token' ? { data: OVERVIEW } : status(401, {}),
      'POST /auth/refresh': () => { renewals += 1; return { access_token: 'new-token', refresh_token: 'refresh-2' } },
    })
    await screen.waitFor(() => shows(screen, 'No open alerts'), 'the overview')
    expect(renewals).toBe(1)
    expect(screen.secureStorage['searchhq.session']).toContain('refresh-2')
  })

  it('asks for a new sign-in when the session cannot be renewed', async () => {
    const screen = open('Main', { 'GET /api/desktop/overview': () => status(401, {}), 'POST /auth/refresh': () => status(401, {}) })
    await screen.waitFor(() => shows(screen, 'Your session has ended'), 'the sign-in form')
    expect(shows(screen, 'No open alerts')).toBe(false)
  })
})

describe('the menu bar', () => {
  it('counts open alerts beside the icon', async () => {
    const updates: any[] = []
    const statusItem = { update: async (options: unknown) => { updates.push(options) }, onPopoverShow: () => () => {}, hide: async () => {} }
    const screen = open('Tray', overview({ alerts: [{ id: 'a', severity: 'warning', subject: 'Close to your search limit', message: '84%' }] }), { desktop: { statusItem, onMessage: () => () => {} } })
    await screen.waitFor(() => shows(screen, 'Worth a look'), 'the headline')
    expect(updates.at(-1)).toMatchObject({ id: 'searchhq', title: '1' })
  })

  it('drops the count when the server cannot be read', async () => {
    const updates: any[] = []
    let show = () => {}
    let fail = false
    const statusItem = { update: async (options: unknown) => { updates.push(options) }, onPopoverShow: (listener: () => void) => { show = listener; return () => {} }, hide: async () => {} }
    const alerts = [{ id: 'a', severity: 'warning', subject: 'Close to your search limit', message: '84%' }]
    const screen = open('Tray', { 'GET /api/desktop/overview': () => fail ? status(503, {}) : { data: { ...OVERVIEW, alerts } } }, { desktop: { statusItem, onMessage: () => () => {} } })
    await screen.waitFor(() => updates.at(-1)?.title === '1', 'the count')
    fail = true
    show()
    await screen.waitFor(() => String(updates.at(-1)?.tooltip).includes('Status unknown'), 'the unknown state')
    expect(updates.at(-1).title).not.toBe('1')
  })
})

describe('Settings', () => {
  const desktop = (launch: Record<string, unknown>) => ({
    onMessage: () => () => {},
    post: async () => true,
    appearance: { set: async (value: string) => value, get: async () => 'system' },
    launchAtLogin: { get: async () => ({ enabled: false, status: 'notRegistered', supported: true }), set: async () => launch },
  })

  it('opens, names the account and signs out', async () => {
    const screen = open('Settings', { 'POST /logout': () => ({}) }, { desktop: desktop({}) })
    await screen.waitFor(() => shows(screen, 'ada@example.test'), 'the account')
    screen.press(screen.byTestID('sign-out')!)
    await screen.waitFor(() => shows(screen, 'Sign in from the main window'), 'the signed-out state')
    expect(screen.secureStorage['searchhq.session']).toBeUndefined()
  })

  it('does not invent a version', async () => {
    const screen = open('Settings', {}, { desktop: desktop({}) })
    await screen.waitFor(() => shows(screen, 'Version'), 'the pane')
    expect(shows(screen, 'Unknown')).toBe(true)
  })
})
