import type { NativeScreen } from '@stacksjs/stx/native/testing'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'bun:test'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { compileNativeBundle } from '@stacksjs/stx/native'
import { mountNativeScreen, status } from '@stacksjs/stx/native/testing'
import mobile, { mobileUrl } from '../../config/mobile'
import {
  BRAND_TINT_HEX,
  chooseAppearanceMode,
  chooseTheme,
  currentLook,
  defaultThemes,
  mobileAppearance,
  onAppearanceChange,
  selectAppearanceMode,
  selectedAppearanceMode,
  selectedLook,
  selectedTheme,
  selectTheme,
  themeOptions,
} from '../../resources/native/desktop/appearance'
import { useMobileTheme } from '../../resources/native/mobile-theme'

const ROOT = path.join(import.meta.dir, '../..')

describe('the phone app config', () => {
  for (const platform of ['ios', 'android'] as const) {
    const config = mobile[platform]

    it(`${platform}: draws native screens, each a file that exists, one tab each`, () => {
      expect(config.renderer).toBe('native')
      expect(config.nativeScreensDir).toBe('resources/native/mobile')
      for (const screen of Object.values(config.nativeScreens))
        expect(fs.existsSync(path.join(ROOT, config.nativeScreensDir, `${screen}.stx`))).toBe(true)
      expect(config.tabs.map(tab => tab.id)).toEqual(Object.keys(config.nativeScreens))
      expect(config.nativeScreens).toEqual({ '/': 'Status', '/settings': 'Settings' })
      for (const tab of config.tabs)
        expect(tab.symbol).toBeTruthy()
    })

    it(`${platform}: carries the SearchHQ icon, tint and the system appearance`, () => {
      expect(fs.existsSync(path.join(ROOT, config.appIcon))).toBe(true)
      // The phone gets its own full-bleed, opaque icon: iOS fills a transparent margin with white.
      expect(config.appIcon).toBe('resources/assets/images/app-icon-phone.png')
      const header = fs.readFileSync(path.join(ROOT, config.appIcon)).subarray(0, 26)
      expect({ width: header.readUInt32BE(16), height: header.readUInt32BE(20), colorType: header[25] }).toEqual({ width: 1024, height: 1024, colorType: 2 })
      expect(config.tintColor).toBe(BRAND_TINT_HEX)
      expect(config.splash.accent).toBe(BRAND_TINT_HEX)
      expect(config.appearance).toBe('system')
      expect(config.capabilities.secureStorage).toBe(true)
    })
  }

  it('keeps its store identifiers', () => {
    expect(mobile.ios.bundleId).toBe('org.searchhq.mobile')
    expect(mobile.android.packageName).toBe('org.searchhq.mobile')
  })

  it('signs in at searchhq.org, like the Mac app, unless MOBILE_URL says otherwise', () => {
    expect(mobileUrl({ MOBILE_URL: 'https://staging.searchhq.org/' })).toBe('https://staging.searchhq.org')
    expect(mobileUrl({ MOBILE_URL: 'searchhq.localhost' })).toBe('https://searchhq.localhost')
    expect(mobileUrl({ MOBILE_URL: ' ' })).toBe('https://searchhq.org')
    expect(mobileUrl({})).toBe('https://searchhq.org')
    expect(mobile.ios.url).toBe(mobile.android.url)
  })
})

/** The Craft host as appearance.ts reaches it, with its storage where a test can read it. */
function stubHost(saved: Record<string, string> = {}, extra: Record<string, unknown> = {}) {
  const store: Record<string, string> = { ...saved }
  ;(globalThis as Record<string, unknown>).craft = {
    storage: { getSync: (key: string) => store[key] ?? null, setSync: (key: string, value: string) => { store[key] = value } },
    ...extra,
  }
  return store
}

describe('one look on the phone and the Mac', () => {
  afterEach(() => { delete (globalThis as Record<string, unknown>).craft })

  it('opens on the Mac defaults, Lavender Postcard and Velvet Dusk', () => {
    stubHost()
    const phone = useMobileTheme()
    expect(defaultThemes).toEqual({ light: 'lavender-postcard', dark: 'velvet-dusk' })
    expect(phone.look()).toMatchObject({ appearanceMode: 'system', light: 'lavender-postcard', dark: 'velvet-dusk' })
    expect(phone.ui().id).toBe(currentLook('light').themeId)
    expect(mobileAppearance('dark').id).toBe(currentLook('dark').themeId)
  })

  it('saves a theme picked on the phone where the Mac reads it', () => {
    const store = stubHost()
    chooseTheme('dark', 'abyssal-trench')
    chooseTheme('light', 'porcelain-morning')
    expect(store['searchhq.desktop.theme.dark']).toBe('abyssal-trench')
    expect(store['searchhq.desktop.theme.light']).toBe('porcelain-morning')
    expect(selectedTheme('dark')).toBe('abyssal-trench')
    expect(currentLook('dark').themeId).toBe('abyssal-trench')
    expect(currentLook('light').themeId).toBe('porcelain-morning')
  })

  it('reads a theme the Mac saved', () => {
    stubHost({ 'searchhq.desktop.theme.dark': 'abyssal-trench', 'searchhq.desktop.appearanceMode': 'dark' })
    const phone = useMobileTheme()
    expect(phone.scheme()).toBe('dark')
    expect(phone.ui().id).toBe('abyssal-trench')
  })

  it('keeps System, Light or Dark across a restart, and the Mac follows it', () => {
    const store = stubHost({}, { appearance: { colorScheme: () => 'light', onChange: () => () => {} } })
    chooseAppearanceMode('dark')
    expect(store['searchhq.desktop.appearanceMode']).toBe('dark')
    // A tab opened later is a fresh bundle: it reads the saved mode, not the system.
    const later = useMobileTheme()
    expect(later.scheme()).toBe('dark')
    expect(selectedAppearanceMode()).toBe('dark')
    expect(currentLook().scheme).toBe('dark')
    chooseAppearanceMode('system')
    expect(useMobileTheme().scheme()).toBe('light')
  })

  it('repaints the screens of this tab when Settings changes the theme or the mode', () => {
    stubHost()
    const heard: string[] = []
    const stop = onAppearanceChange(() => heard.push(selectedLook().dark))
    chooseTheme('dark', 'moss-cathedral')
    chooseAppearanceMode('dark')
    stop()
    chooseTheme('dark', 'static-noir')
    expect(heard).toEqual(['moss-cathedral', 'moss-cathedral'])
  })

  it('repaints a tab when it comes back into view after another tab saved a theme', () => {
    let appear: (() => unknown) | undefined
    let stopped = false
    stubHost({}, {
      navigation: {
        onAppear: (listener: () => unknown) => {
          appear = listener
          return () => { stopped = true }
        },
      },
    })
    const status = useMobileTheme()
    const stop = status.follow()
    // The Settings tab is another bundle: it writes the shared storage, and no
    // listener in this bundle hears it.
    selectAppearanceMode('dark')
    selectTheme('dark', 'abyssal-trench')
    expect(status.look().appearanceMode).toBe('system')
    appear?.()
    expect(status.scheme()).toBe('dark')
    expect(status.ui().id).toBe('abyssal-trench')
    stop()
    expect(stopped).toBe(true)
  })

  it('follows without a navigation host', () => {
    stubHost()
    const stop = useMobileTheme().follow()
    expect(() => stop()).not.toThrow()
  })
})

/** WCAG 2 contrast of Display P3 colours, translucent ones laid over what is under them. */
type RGBA = [number, number, number, number]
function parse(color: string): RGBA {
  const p3 = color.match(/^color\(display-p3 ([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)$/)
  if (p3)
    return [Number(p3[1]), Number(p3[2]), Number(p3[3]), p3[4] ? Number(p3[4]) : 1]
  const hex = color.match(/^#([0-9a-f]{6})([0-9a-f]{2})?$/i)
  if (!hex)
    throw new Error(`unreadable colour ${color}`)
  const at = (i: number) => Number.parseInt(hex[1]!.slice(i, i + 2), 16) / 255
  return [at(0), at(2), at(4), hex[2] ? Number.parseInt(hex[2], 16) / 255 : 1]
}
const linear = (v: number) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
// The luminance row of the Display P3 (D65) to XYZ matrix.
const luminance = ([r, g, b]: RGBA) => 0.2289746 * linear(r) + 0.6917385 * linear(g) + 0.0792869 * linear(b)
const over = (top: RGBA, under: RGBA): RGBA => [0, 1, 2].map(i => top[i]! * top[3] + under[i]! * (1 - top[3])).concat(1) as RGBA
function contrast(fg: string, bg: RGBA): number {
  const [a, b] = [luminance(over(parse(fg), bg)), luminance(bg)]
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

describe('the phone is legible in every theme', () => {
  it('draws every surface from the theme, and its text reads on it', () => {
    const misses: string[] = []
    for (const scheme of ['light', 'dark'] as const) {
      expect(themeOptions(scheme)).toHaveLength(scheme === 'light' ? 14 : 27)
      for (const { value } of themeOptions(scheme)) {
        const ui = mobileAppearance(scheme, value)
        expect(ui.id).toBe(value)
        const canvas = parse(ui.canvas.backgroundColor)
        const card = over(parse(ui.card.backgroundColor), canvas)
        const primary = over(parse(ui.primary.backgroundColor), card)
        const checks: Array<[string, number, number]> = [
          ['text on a card', contrast(ui.text.color, card), 4.5],
          ['secondary text on a card', contrast(ui.secondary.color, card), 4.5],
          ['button label', contrast(ui.onPrimary.color, primary), 4.5],
        ]
        for (const [what, ratio, floor] of checks) {
          if (ratio < floor)
            misses.push(`${value}: ${what} ${ratio.toFixed(2)}`)
        }
      }
    }
    expect(misses).toEqual([])
  })
})

// A session as keychainSession writes it: the account, and the bare token the
// app's screens share, so a sign-out in one tab reaches the others.
const SESSION = { 'searchhq.session': JSON.stringify({ token: 'old-token', refreshToken: 'refresh-1', email: 'ada@example.test' }), 'auth.token': 'old-token' }

const OVERVIEW = {
  team: 'Ada Co',
  checkedAt: '2026-12-23T10:32:00.000Z',
  projects: 2,
  clusters: [{ id: 'c1', name: 'Shop', region: 'nbg1', size: 's-2vcpu-4gb', hostname: 'shop.example.test', status: 'planned' }],
  usage: { searches: 12_345, includedSearches: 100_000, limitPercent: 12, plan: 'Growth', dedicatedHourlyCents: 0 },
  alerts: [] as Array<{ id: string, severity: string, subject: string, message: string }>,
}

describe('the phone screens', () => {
  let code = ''
  let work = ''

  beforeAll(async () => {
    work = fs.mkdtempSync(path.join(os.tmpdir(), 'searchhq-mobile-'))
    const screens = Object.fromEntries(Object.values(mobile.ios.nativeScreens).map(name => [name, path.join(ROOT, mobile.ios.nativeScreensDir, `${name}.stx`)]))
    const compiled = await compileNativeBundle({ screens, initialScreen: 'Status', outFile: path.join(work, 'native-screen.js'), root: ROOT })
    // The framework's browser-only <style> and <script> are left out of every screen.
    const problems = ((compiled as { diagnostics?: Array<{ message: string }> }).diagnostics ?? []).filter(d => !/^dropped-subtree: (?:style|script)$/.test(d.message))
    expect(problems).toEqual([])
    code = fs.readFileSync(compiled.outFile!, 'utf8')
  }, 60_000)

  afterAll(() => fs.rmSync(work, { recursive: true, force: true }))

  type Answers = Record<string, (init: { body?: any, headers?: Record<string, string> }) => unknown>

  function open(screen: 'Status' | 'Settings', answers: Answers, options: { signedIn?: boolean, storage?: Record<string, string> } = {}): NativeScreen {
    return mountNativeScreen(code, screen, {
      platform: 'ios',
      appURL: 'https://searchhq.test',
      appVersion: '',
      appBuild: '',
      keychain: options.signedIn === false ? {} : { ...SESSION },
      storage: options.storage ?? {},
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

  describe('Status', () => {
    it('shows the team, clusters, searches and alerts the server answered with', async () => {
      const screen = open('Status', overview())
      await screen.waitFor(() => shows(screen, 'No open alerts'), 'the headline')
      expect(shows(screen, 'Ada Co')).toBe(true)
      expect(shows(screen, 'Shop (Planned, not running)')).toBe(true)
      expect(shows(screen, '12,345')).toBe(true)
      expect(shows(screen, '100,000 included in Growth')).toBe(true)
      expect(shows(screen, '$0.00 per hour')).toBe(true)
    })

    it('notes the shared pool when the team has no dedicated cluster', async () => {
      const screen = open('Status', overview({ clusters: [], usage: { ...OVERVIEW.usage, dedicatedHourlyCents: null as unknown as number } }))
      await screen.waitFor(() => shows(screen, 'searched in the shared pool'), 'the shared-pool note')
      expect(screen.byTestID('hourly')).toBeUndefined()
    })

    it('claims nothing when the server cannot be read', async () => {
      const screen = open('Status', { 'GET /api/desktop/overview': () => status(500, {}) })
      await screen.waitFor(() => shows(screen, 'Status unknown'), 'the unknown state')
      expect(shows(screen, 'No open alerts')).toBe(false)
      expect(shows(screen, 'Searches this period')).toBe(false)
      expect(shows(screen, 'answered with an error (500)')).toBe(true)
    })

    it('dates the numbers it still shows after a failed refresh', async () => {
      let fail = false
      const screen = open('Status', { 'GET /api/desktop/overview': () => fail ? status(503, {}) : { data: OVERVIEW } })
      await screen.waitFor(() => shows(screen, 'Updated at'), 'the first load')
      fail = true
      screen.press(screen.byTestID('refresh')!)
      await screen.waitFor(() => shows(screen, 'These numbers are from'), 'the stale note')
      expect(shows(screen, 'Status unknown')).toBe(true)
    })

    it('lists an open alert and puts it in the headline', async () => {
      const screen = open('Status', overview({ alerts: [{ id: 'a', severity: 'critical', subject: 'Search limit reached', message: 'Raise it.' }] }))
      await screen.waitFor(() => shows(screen, 'Needs attention'), 'the alert headline')
      expect(shows(screen, 'Search limit reached')).toBe(true)
      expect(shows(screen, 'Open alerts (1)')).toBe(true)
    })

    it('signs in with a password and a two-factor code, and keeps the session in secure storage', async () => {
      const sent: unknown[] = []
      const screen = open('Status', {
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
      const screen = open('Status', { 'POST /login': () => status(401, { message: 'Incorrect email or password' }) }, { signedIn: false })
      await screen.waitFor(() => Boolean(screen.byTestID('email')), 'the sign-in form')
      screen.type(screen.byTestID('email')!, 'ada@example.test')
      screen.type(screen.byTestID('password')!, 'wrong')
      screen.press(screen.byTestID('sign-in-submit')!)
      await screen.waitFor(() => shows(screen, 'Incorrect email or password'), 'the refusal')
    })

    it('asks for a new sign-in when the session cannot be renewed', async () => {
      const screen = open('Status', { 'GET /api/desktop/overview': () => status(401, {}), 'POST /auth/refresh': () => status(401, {}) })
      await screen.waitFor(() => shows(screen, 'Your session has ended'), 'the sign-in form')
      expect(shows(screen, 'No open alerts')).toBe(false)
    })

    it('shows the sign-in form again after the Settings tab signed out', async () => {
      const screen = open('Status', overview())
      await screen.waitFor(() => shows(screen, 'No open alerts'), 'the overview')
      // Settings is another bundle: its sign-out reaches this one through the
      // shared session token, as Craft reports it.
      delete screen.secureStorage['searchhq.session']
      screen.setSessionToken(null)
      await screen.waitFor(() => Boolean(screen.byTestID('sign-in')), 'the sign-in form')
      expect(shows(screen, 'Ada Co')).toBe(false)
    })
  })

  describe('Settings', () => {
    it('names the account and signs out', async () => {
      const screen = open('Settings', { 'POST /logout': () => ({}) })
      await screen.waitFor(() => shows(screen, 'ada@example.test'), 'the account')
      screen.press(screen.byTestID('sign-out')!)
      await screen.waitFor(() => shows(screen, 'Nobody. Sign in on the Status tab.'), 'the signed-out state')
      expect(screen.secureStorage['searchhq.session']).toBeUndefined()
      expect(screen.byTestID('sign-out')).toBeUndefined()
    })

    it('signs out here even when the server cannot be told', async () => {
      const screen = open('Settings', { 'POST /logout': () => status(503, {}) })
      await screen.waitFor(() => Boolean(screen.byTestID('sign-out')), 'the sign-out button')
      screen.press(screen.byTestID('sign-out')!)
      await screen.waitFor(() => shows(screen, 'Nobody.'), 'the signed-out state')
      expect(screen.secureStorage['searchhq.session']).toBeUndefined()
    })

    it('offers every Rex theme and tags the SearchHQ defaults', async () => {
      const screen = open('Settings', {})
      await screen.waitFor(() => Boolean(screen.byTestID('mobile-swatch-velvet-dusk')), 'the swatches')
      for (const scheme of ['light', 'dark'] as const) {
        for (const { value } of themeOptions(scheme))
          expect(screen.byTestID(`mobile-swatch-${value}`)).toBeDefined()
      }
      expect(screen.texts().filter(t => t === 'Default')).toHaveLength(2)
      expect(shows(screen, 'SearchHQ opens with Lavender Postcard')).toBe(true)
      expect(shows(screen, 'SearchHQ opens with Velvet Dusk')).toBe(true)
    })

    it('saves a picked theme and mode under the keys the Mac app reads', async () => {
      const screen = open('Settings', {})
      await screen.waitFor(() => Boolean(screen.byTestID('mobile-swatch-abyssal-trench')), 'the swatches')
      screen.press(screen.byTestID('mobile-swatch-abyssal-trench')!)
      screen.press(screen.byTestID('mobile-appearance-dark')!)
      await screen.waitFor(() => shows(screen, 'Showing Abyssal Trench'), 'the repaint')
      expect(screen.stored['searchhq.desktop.theme.dark']).toBe('abyssal-trench')
      expect(screen.stored['searchhq.desktop.appearanceMode']).toBe('dark')
    })

    it('opens on what was saved before', async () => {
      const screen = open('Settings', {}, { storage: { 'searchhq.desktop.appearanceMode': 'dark', 'searchhq.desktop.theme.dark': 'abyssal-trench' } })
      await screen.waitFor(() => shows(screen, 'Showing Abyssal Trench'), 'the saved look')
      expect(shows(screen, 'Dark theme (Active)')).toBe(true)
    })

    it('does not invent a version', async () => {
      const screen = open('Settings', {})
      await screen.waitFor(() => shows(screen, 'Version'), 'the about row')
      expect(shows(screen, 'Unknown')).toBe(true)
    })
  })
})
