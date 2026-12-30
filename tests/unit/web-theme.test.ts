import { describe, expect, it } from 'bun:test'
import { paletteFor, themeOptions } from '@stacksjs/stx/native/desktop'
import SaveThemeAction from '../../app/Actions/Account/SaveThemeAction'
import {
  cameFromOwnPage,
  colorChannels,
  isThemeId,
  resolveThemeIds,
  THEME_COOKIES,
  THEME_DEFAULTS,
  THEME_PICKER_PATH,
  THEME_SELECTORS,
  themeBarColors,
  themeCards,
  themeCookie,
  themeCss,
  themeStyleTag,
  themeTokens,
} from '../../app/Support/web-theme'
import { defaultThemes } from '../../resources/native/desktop/appearance'

// The colour roles config/css.ts points ts-css at that a palette replaces.
// Leaving one out would let a brand colour show through a Rex theme.
const TOKENS = [
  'color-scheme',
  ...['fg', 'fg-strong', 'fg-muted', 'fg-soft', 'fg-subtle', 'page', 'content', 'panel', 'field', 'surface', 'surface-raised', 'surface-sunken', 'surface-hover', 'surface-raised-hover', 'surface-sunken-hover', 'field-hover', 'inverse', 'inverse-ink', 'line', 'line-strong', 'line-hover', 'link', 'link-hover', 'accent', 'accent-solid', 'accent-solid-hover', 'accent-ink', 'accent-soft', 'accent-soft-ink', 'success', 'success-soft', 'success-soft-ink', 'warning', 'warning-soft', 'warning-soft-ink', 'danger', 'danger-fg', 'danger-soft', 'danger-soft-ink', 'danger-line', 'secondary', 'secondary-soft', 'secondary-soft-ink'].map(role => `--shq-color-${role}`),
]

describe('web Rex theme catalog (#2)', () => {
  it('opens on the same pair as the Mac and phone apps', () => {
    expect({ light: defaultThemes.light, dark: defaultThemes.dark }).toEqual({ ...THEME_DEFAULTS })
    expect(THEME_DEFAULTS).toEqual({ light: 'lavender-postcard', dark: 'velvet-dusk' })
  })

  it('offers the whole catalog, 14 light and 27 dark, default first', () => {
    const light = themeCards('light', THEME_DEFAULTS.light)
    const dark = themeCards('dark', THEME_DEFAULTS.dark)
    expect(light).toHaveLength(14)
    expect(dark).toHaveLength(27)
    expect(light[0]).toMatchObject({ id: 'lavender-postcard', isDefault: true, isOn: true, pressed: 'true' })
    expect(dark[0]).toMatchObject({ id: 'velvet-dusk', isDefault: true, isOn: true, pressed: 'true' })
    expect(light.filter(c => c.isDefault)).toHaveLength(1)
    expect(dark.filter(c => c.isDefault)).toHaveLength(1)
  })

  it('maps every theme onto every colour role, with no empty values', () => {
    for (const scheme of ['light', 'dark'] as const) {
      for (const { value } of themeOptions(scheme)) {
        const tokens = themeTokens(paletteFor(scheme, value))
        expect(Object.keys(tokens).sort()).toEqual([...TOKENS].sort())
        for (const v of Object.values(tokens))
          expect(v.trim().length).toBeGreaterThan(0)
        expect(tokens['color-scheme']).toBe(scheme)
      }
    }
  })

  it('falls back to the defaults for missing or tampered cookies', () => {
    expect(resolveThemeIds(undefined)).toEqual(THEME_DEFAULTS)
    expect(resolveThemeIds({})).toEqual(THEME_DEFAULTS)
    expect(resolveThemeIds({
      [THEME_COOKIES.light]: '</style><script>',
      [THEME_COOKIES.dark]: 'lavender-postcard', // a light id in the dark slot
    })).toEqual(THEME_DEFAULTS)
  })

  it('honours a valid choice per scheme', () => {
    expect(resolveThemeIds({ [THEME_COOKIES.light]: 'buttercream-diner', [THEME_COOKIES.dark]: 'abyssal-trench' }))
      .toEqual({ light: 'buttercream-diner', dark: 'abyssal-trench' })
    expect(resolveThemeIds({ [THEME_COOKIES.dark]: 'abyssal-trench' }))
      .toEqual({ light: THEME_DEFAULTS.light, dark: 'abyssal-trench' })
  })

  it('only accepts catalog ids for the right scheme', () => {
    expect(isThemeId('light', 'lavender-postcard')).toBe(true)
    expect(isThemeId('dark', 'lavender-postcard')).toBe(false)
    expect(isThemeId('dark', 'velvet-dusk')).toBe(true)
    expect(isThemeId('dark', undefined)).toBe(false)
  })

  it('follows the colour mode class on the dashboard only', () => {
    const css = themeCss(THEME_DEFAULTS)
    expect(css).toContain(`${THEME_SELECTORS.light} { color-scheme: light;`)
    expect(css).toContain(`${THEME_SELECTORS.dark} { color-scheme: dark;`)
    expect(THEME_SELECTORS.light).toContain('[data-area=\'dashboard\']')
    expect(THEME_SELECTORS.dark).toContain('.dark[data-area=\'dashboard\']')
    // No media query: System, Light and Dark are the `dark` class stx's colour mode sets.
    expect(css).not.toContain('@media')
    // Nothing a cookie controls reaches the stylesheet unvalidated.
    expect(themeStyleTag({ [THEME_COOKIES.light]: '</style><script>alert(1)</script>' })).not.toContain('<script>')
    expect(themeStyleTag({ [THEME_COOKIES.dark]: 'abyssal-trench' })).toContain(paletteFor('dark', 'abyssal-trench').terminalBackground)
  })

  it('colours the browser bar with the chosen pair', () => {
    expect(themeBarColors(undefined)).toEqual({
      light: paletteFor('light', 'lavender-postcard').backgroundHex,
      dark: paletteFor('dark', 'velvet-dusk').backgroundHex,
    })
    expect(themeBarColors({ [THEME_COOKIES.dark]: 'abyssal-trench' }).dark).toBe(paletteFor('dark', 'abyssal-trench').backgroundHex)
  })

  it('marks the current choice and keeps the default card first', () => {
    const cards = themeCards('dark', 'abyssal-trench')
    expect(cards[0]).toMatchObject({ id: THEME_DEFAULTS.dark, isDefault: true, isOn: false, pressed: 'false' })
    expect(cards.filter(c => c.isOn).map(c => c.id)).toEqual(['abyssal-trench'])
  })

  it('stores each choice for a year, secure only over https', () => {
    expect(themeCookie('dark', 'abyssal-trench', false))
      .toBe('searchhq_theme_dark=abyssal-trench; path=/; max-age=31536000; samesite=lax')
    expect(themeCookie('light', 'lavender-postcard', true)).toEndWith('; secure')
  })
})

describe('theme route origin check (#2)', () => {
  const post = (headers: Record<string, string>, url = 'http://127.0.0.1:3008/api/theme') => new Request(url, { method: 'POST', headers })

  it('accepts a form post from our own pages behind the views server', () => {
    expect(cameFromOwnPage(post({ 'origin': 'http://localhost:3000', 'sec-fetch-site': 'same-origin', 'x-forwarded-host': 'localhost:3000' }), 'searchhq.localhost')).toBe(true)
    expect(cameFromOwnPage(post({ 'origin': 'https://searchhq.org', 'sec-fetch-site': 'same-origin' }), 'https://searchhq.org')).toBe(true)
    expect(cameFromOwnPage(post({ 'origin': 'https://www.searchhq.org', 'sec-fetch-site': 'same-origin' }), 'searchhq.org')).toBe(true)
  })

  it('refuses another site, and requests that carry neither header', () => {
    expect(cameFromOwnPage(post({ 'origin': 'https://evil.example', 'sec-fetch-site': 'cross-site' }), 'searchhq.org')).toBe(false)
    expect(cameFromOwnPage(post({ 'origin': 'https://evil.example', 'x-forwarded-host': 'searchhq.org' }), 'searchhq.org')).toBe(false)
    expect(cameFromOwnPage(post({}), 'searchhq.org')).toBe(false)
  })
})

describe('SaveThemeAction (#2)', () => {
  /** A plain form POST as the router hands it over: headers plus `get()` for the fields. */
  function formPost(headers: Record<string, string>, fields: Record<string, string>, url = 'https://searchhq.org/api/theme') {
    const request = new Request(url, { method: 'POST', headers }) as Request & { get: (name: string) => string | undefined }
    request.get = (name: string) => fields[name]
    return request
  }
  const own = { 'origin': 'https://searchhq.org', 'sec-fetch-site': 'same-origin', 'host': 'searchhq.org' }

  it('refuses a post from another site with 403 and sets nothing', async () => {
    const res = await SaveThemeAction.handle(formPost({ 'origin': 'https://evil.example', 'sec-fetch-site': 'cross-site' }, { scheme: 'dark', theme: 'abyssal-trench' }) as never) as Response
    expect(res.status).toBe(403)
    expect(res.headers.get('set-cookie')).toBeNull()
  })

  it('refuses an unknown theme or a theme for the other scheme', async () => {
    for (const fields of [{ scheme: 'dark', theme: 'not-a-theme' }, { scheme: 'dark', theme: 'lavender-postcard' }, { scheme: 'sepia', theme: 'velvet-dusk' }]) {
      const res = await SaveThemeAction.handle(formPost(own, fields) as never) as Response
      expect(res.status, JSON.stringify(fields)).toBe(422)
      expect(res.headers.get('set-cookie')).toBeNull()
    }
  })

  it('stores a valid choice and sends the browser back to the picker', async () => {
    const res = await SaveThemeAction.handle(formPost(own, { scheme: 'dark', theme: 'abyssal-trench' }) as never) as Response
    expect(res.status).toBe(303)
    expect(res.headers.get('location')).toBe(THEME_PICKER_PATH)
    expect(res.headers.get('set-cookie')).toBe(themeCookie('dark', 'abyssal-trench', true))
  })

  it('leaves the cookie usable over plain http in development', async () => {
    const res = await SaveThemeAction.handle(formPost({ 'origin': 'http://localhost:3000', 'sec-fetch-site': 'same-origin', 'x-forwarded-host': 'localhost:3000' }, { scheme: 'light', theme: 'glacier-mint' }, 'http://127.0.0.1:3008/api/theme') as never) as Response
    expect(res.status).toBe(303)
    expect(res.headers.get('set-cookie')).toBe(themeCookie('light', 'glacier-mint', false))
  })
})

/** WCAG 2 contrast of Display P3 colours, as tests/unit/desktop-appearance.test.ts computes it. */
type RGBA = [number, number, number, number]
const linear = (v: number) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
const luminance = ([r, g, b]: RGBA) => 0.2289746 * linear(r) + 0.6917385 * linear(g) + 0.0792869 * linear(b)
const over = (top: RGBA, under: RGBA): RGBA => [0, 1, 2].map(i => top[i]! * top[3] + under[i]! * (1 - top[3])).concat(1) as RGBA
function contrast(fg: string, bg: string, base: string): number {
  const under = over(colorChannels(bg), colorChannels(base))
  const [a, b] = [luminance(over(colorChannels(fg), under)), luminance(under)]
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

describe('legible in every theme (#2)', () => {
  it('dashboard text, links, buttons, notices and field outlines clear WCAG AA', () => {
    // [text, background, minimum]: text 4.5:1, field and button outlines 3:1.
    const pairs: [string, string, number][] = [
      ['fg', 'page', 4.5],
      ['fg', 'panel', 4.5],
      ['fg', 'surface', 4.5],
      ['fg-muted', 'page', 4.5],
      ['fg-muted', 'panel', 4.5],
      ['fg-muted', 'surface', 4.5],
      ['fg-soft', 'surface-sunken', 4.5],
      ['link', 'page', 4.5],
      ['link', 'panel', 4.5],
      ['link', 'surface', 4.5],
      ['link-hover', 'panel', 4.5],
      ['accent-ink', 'accent-solid', 4.5],
      ['accent-soft-ink', 'accent-soft', 4.5],
      ['danger', 'panel', 4.5],
      ['danger', 'danger-soft', 4.5],
      ['danger-soft-ink', 'danger-soft', 4.5],
      ['warning', 'panel', 4.5],
      ['warning-soft-ink', 'warning-soft', 4.5],
      ['success', 'panel', 4.5],
      ['success-soft-ink', 'success-soft', 4.5],
      ['inverse-ink', 'inverse', 4.5],
      ['line-strong', 'panel', 3],
      ['line-strong', 'surface', 3],
      ['line-strong', 'page', 3],
    ]
    const misses: string[] = []
    for (const scheme of ['light', 'dark'] as const) {
      for (const { value } of themeOptions(scheme)) {
        const t = themeTokens(paletteFor(scheme, value))
        const role = (name: string) => t[`--shq-color-${name}`]!
        for (const [fg, bg, min] of pairs) {
          // Translucent roles are painted over the panel they sit on.
          const ratio = contrast(role(fg), role(bg), role('panel'))
          if (ratio < min)
            misses.push(`${value} ${fg} on ${bg}: ${ratio.toFixed(2)}`)
        }
      }
    }
    expect(misses).toEqual([])
  })
})
