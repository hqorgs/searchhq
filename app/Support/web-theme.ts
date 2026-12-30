import type { DesktopScheme, DesktopThemeSwatch, RexDesktopPalette } from '@stacksjs/stx/native/desktop'
import { paletteFor, themeOptions, themeSwatches } from '@stacksjs/stx/native/desktop'

/**
 * The Rex theme catalog on the web dashboard (hqorgs/searchhq#2, rolled out
 * across the HQ apps in hqorgs/bughq#65).
 *
 * stx ships 41 Rex palettes (14 light, 27 dark). Every HQ app offers the same
 * catalog and differs only in its default pair. SearchHQ opens on the same
 * pair as its Mac and phone apps (resources/native/desktop/appearance.ts), and
 * tests/unit/web-theme.test.ts keeps the two from drifting.
 *
 * Only the dashboard prints this theme (layouts/dashboard.stx opts in through
 * partials/head.stx). The marketing site, the docs and the sign-in pages keep
 * the SearchHQ brand tokens.
 *
 * Which of the two themes shows is the colour mode the rest of the site
 * already uses: stx's pre-paint script puts `dark` on <html> from the
 * `searchhq-color-mode` preference (config/ui.ts), and <ThemeToggle> changes
 * it. The stylesheet below writes the light theme for `html` without that
 * class and the dark theme for `html.dark`, so System, Light and Dark have one
 * source of truth. The two theme choices live in cookies, so the server themes
 * the first paint.
 */
export const THEME_DEFAULTS = { light: 'lavender-postcard', dark: 'velvet-dusk' } as const

export const THEME_COOKIES: Record<DesktopScheme, string> = {
  light: 'searchhq_theme_light',
  dark: 'searchhq_theme_dark',
}

/** One year, in seconds. The choice is a preference, not a session. */
export const THEME_COOKIE_MAX_AGE = 60 * 60 * 24 * 365

/** Where the picker lives; the save route sends the browser back here. */
export const THEME_PICKER_PATH = '/dashboard/account#appearance'

type CookieMap = Record<string, string | undefined> | undefined

const KNOWN: Record<DesktopScheme, Set<string>> = {
  light: new Set(themeOptions('light').map(o => o.value)),
  dark: new Set(themeOptions('dark').map(o => o.value)),
}

/** True when `id` is a catalog theme for `scheme`. */
export function isThemeId(scheme: DesktopScheme, id: unknown): id is string {
  return typeof id === 'string' && KNOWN[scheme].has(id)
}

/** The theme ids to render, from a cookie map. Anything unknown is the default. */
export function resolveThemeIds(cookies: CookieMap): Record<DesktopScheme, string> {
  const light = cookies?.[THEME_COOKIES.light]
  const dark = cookies?.[THEME_COOKIES.dark]
  return {
    light: isThemeId('light', light) ? light : THEME_DEFAULTS.light,
    dark: isThemeId('dark', dark) ? dark : THEME_DEFAULTS.dark,
  }
}

type Channels = [number, number, number, number]

/** A palette colour as Display P3 channels: palettes give `color(display-p3 ...)` or `#rrggbb`. */
export function colorChannels(color: string): Channels {
  const p3 = color.match(/^color\(display-p3 ([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)$/)
  if (p3)
    return [Number(p3[1]), Number(p3[2]), Number(p3[3]), p3[4] ? Number(p3[4]) : 1]
  const hex = color.match(/^#([0-9a-f]{6})$/i)
  if (!hex)
    throw new Error(`Unreadable palette colour ${color}`)
  const at = (i: number) => Number.parseInt(hex[1]!.slice(i, i + 2), 16) / 255
  return [at(0), at(2), at(4), 1]
}

/**
 * `weight` of `a` over `1 - weight` of `b`, as a plain colour rather than a
 * CSS color-mix(), so the contrast test can measure what the browser paints.
 */
function mix(a: string, b: string, weight: number): string {
  const x = colorChannels(a)
  const y = colorChannels(b)
  const channel = (i: number) => (x[i]! * weight + y[i]! * (1 - weight)).toFixed(6)
  return `color(display-p3 ${channel(0)} ${channel(1)} ${channel(2)})`
}

/**
 * A palette mapped onto SearchHQ's colour roles: the `--shq-color-*` tokens of
 * resources/assets/styles/tokens.css, which config/css.ts points every ts-css
 * utility and every @stacksjs/components role at.
 *
 * Text never sits on surfaceRaised or sidebarBackground: secondary text lands
 * just under 4.5:1 on those in a few palettes, so the sidebar and panels use
 * paneBackground, and the surface role is eased toward it. Solid status buttons (`*-solid`, `*-ink`) and the info and
 * secondary tones the palettes have no pair for keep the brand values, which
 * tokens.css already swaps for dark mode. tests/unit/web-theme.test.ts holds
 * every text pair to WCAG AA in all 41 themes.
 */
export function themeTokens(p: RexDesktopPalette): Record<string, string> {
  // Fields, lists and notices sit on this. Secondary text lands at 4.4999:1 on
  // surfaceSubtle in three light palettes, so it leans a fifth toward the pane.
  const surface = mix(p.surfaceSubtle, p.paneBackground, 0.8)
  return {
    'color-scheme': p.appearance,
    '--shq-color-fg': p.content,
    '--shq-color-fg-strong': p.content,
    '--shq-color-fg-muted': p.contentSecondary,
    '--shq-color-fg-soft': p.contentSecondary,
    '--shq-color-fg-subtle': mix(p.contentSecondary, p.paneBackground, 0.7),
    '--shq-color-page': p.terminalBackground,
    '--shq-color-content': p.paneBackground,
    '--shq-color-panel': p.paneBackground,
    '--shq-color-field': p.paneBackground,
    '--shq-color-surface': surface,
    '--shq-color-surface-raised': p.surfaceRaised,
    '--shq-color-surface-sunken': surface,
    '--shq-color-surface-hover': p.controlHover,
    '--shq-color-surface-raised-hover': p.controlPressed,
    '--shq-color-surface-sunken-hover': p.controlPressed,
    '--shq-color-field-hover': p.surfaceSubtle,
    '--shq-color-inverse': p.content,
    '--shq-color-inverse-ink': p.terminalBackground,
    '--shq-color-line': p.strokeSubtle,
    // The outline of fields and buttons: 3:1 against every surface, like the brand's.
    '--shq-color-line-strong': mix(p.contentSecondary, p.stroke, 0.85),
    '--shq-color-line-hover': p.contentSecondary,
    '--shq-color-link': p.accent,
    '--shq-color-link-hover': mix(p.accent, p.content, 0.7),
    '--shq-color-accent': p.accent,
    '--shq-color-accent-solid': p.accentSolid,
    '--shq-color-accent-solid-hover': mix(p.accentSolid, p.content, 0.86),
    '--shq-color-accent-ink': p.accentOnSolid,
    '--shq-color-accent-soft': p.accentContainer,
    '--shq-color-accent-soft-ink': p.accent,
    '--shq-color-success': p.success,
    '--shq-color-success-soft': p.successContainer,
    '--shq-color-success-soft-ink': p.success,
    '--shq-color-warning': p.warning,
    '--shq-color-warning-soft': p.warningContainer,
    '--shq-color-warning-soft-ink': p.warning,
    '--shq-color-danger': p.danger,
    '--shq-color-danger-fg': p.danger,
    '--shq-color-danger-soft': p.dangerContainer,
    '--shq-color-danger-soft-ink': p.danger,
    '--shq-color-danger-line': mix(p.danger, p.paneBackground, 0.35),
    '--shq-color-secondary': p.contentSecondary,
    '--shq-color-secondary-soft': surface,
    '--shq-color-secondary-soft-ink': p.content,
  }
}

function block(selector: string, tokens: Record<string, string>): string {
  const body = Object.entries(tokens).map(([k, v]) => `${k}: ${v};`).join(' ')
  return `${selector} { ${body} }`
}

/**
 * The two selectors follow the `dark` class stx's colour mode puts on <html>,
 * and only on the dashboard's <html data-area="dashboard">. Each outranks both
 * `:root` and `.dark` in tokens.css, whichever stylesheet the browser reads
 * last, and the dark one outranks the light one.
 */
export const THEME_SELECTORS: Record<DesktopScheme, string> = {
  light: 'html[data-area=\'dashboard\']:not(.dark)',
  dark: 'html.dark[data-area=\'dashboard\']',
}

/** The stylesheet for one light/dark pair. */
export function themeCss(ids: Record<DesktopScheme, string>): string {
  const light = themeTokens(paletteFor('light', ids.light, THEME_DEFAULTS))
  const dark = themeTokens(paletteFor('dark', ids.dark, THEME_DEFAULTS))
  return [block(THEME_SELECTORS.light, light), block(THEME_SELECTORS.dark, dark)].join('\n')
}

/** The token overrides as a <style> tag, for the dashboard's head to print with {!! !!}. */
export function themeStyleTag(cookies: CookieMap): string {
  return `<style data-searchhq-theme>${themeCss(resolveThemeIds(cookies))}</style>`
}

/** The browser bar colours for the light and dark themes, for resources/partials/head.stx. */
export function themeBarColors(cookies: CookieMap): Record<DesktopScheme, string> {
  const ids = resolveThemeIds(cookies)
  return {
    light: paletteFor('light', ids.light, THEME_DEFAULTS).backgroundHex,
    dark: paletteFor('dark', ids.dark, THEME_DEFAULTS).backgroundHex,
  }
}

export interface ThemeCard {
  id: string
  name: string
  scheme: DesktopScheme
  isDefault: boolean
  isOn: boolean
  pressed: 'true' | 'false'
  /** The preview's own colours, inline: they are data, one set per theme. */
  previewStyle: string
  inkStyle: string
  accentStyle: string
  dotStyles: [string, string, string]
}

/** The picker's cards for one scheme, the default first. */
export function themeCards(scheme: DesktopScheme, selected: string): ThemeCard[] {
  return themeSwatches(scheme, THEME_DEFAULTS).map((s: DesktopThemeSwatch) => {
    const dot = (i: number) => `background-color: ${s.ansi[i] ?? s.accentSolid}`
    return {
      id: s.id,
      name: s.name,
      scheme,
      isDefault: s.isDefault,
      isOn: s.id === selected,
      pressed: s.id === selected ? 'true' : 'false',
      previewStyle: `background-color: ${s.backgroundHex}; border-color: color-mix(in srgb, ${s.foregroundHex} 14%, transparent)`,
      inkStyle: `background-color: ${s.foregroundHex}`,
      accentStyle: `background-color: ${s.accentSolid}`,
      dotStyles: [dot(1), dot(2), dot(4)],
    }
  })
}

/** The Set-Cookie value that stores `id` for `scheme`. */
export function themeCookie(scheme: DesktopScheme, id: string, secure: boolean): string {
  return `${THEME_COOKIES[scheme]}=${encodeURIComponent(id)}; path=/; max-age=${THEME_COOKIE_MAX_AGE}; samesite=lax${secure ? '; secure' : ''}`
}

/** What the origin check reads of a request: a fetch Request, or the router's. */
export interface OwnPageRequest {
  url: string
  headers: { get: (name: string) => string | null }
}

/**
 * Did this POST come from one of our own pages? A plain form carries no CSRF
 * token, so the theme route checks where it came from instead: a browser sends
 * `Sec-Fetch-Site` and `Origin` on every form POST, and a page cannot forge
 * either. The Origin's host must be this app's: the configured APP_URL (with
 * or without `www.`), the host the browser asked for (`X-Forwarded-Host`, set
 * by the views server that forwards /api), or the request's own host.
 */
export function cameFromOwnPage(request: OwnPageRequest, appUrl: string): boolean {
  const site = request.headers.get('sec-fetch-site')
  if (site && site !== 'same-origin' && site !== 'none')
    return false
  const origin = request.headers.get('origin')
  if (!origin)
    return Boolean(site)
  let originHost: string
  try {
    originHost = new URL(origin).host
  }
  catch {
    return false
  }
  const own = new Set<string>()
  const add = (value: string | null | undefined) => {
    const host = String(value || '').split(',')[0]!.trim().toLowerCase()
    if (host)
      own.add(host)
  }
  try {
    add(new URL(request.url).host)
  }
  catch {}
  add(request.headers.get('host'))
  add(request.headers.get('x-forwarded-host'))
  const configured = String(appUrl || '').replace(/\/+$/, '')
  if (configured) {
    try {
      const url = new URL(/^https?:\/\//.test(configured) ? configured : `https://${configured}`)
      add(url.host)
      add(`www.${url.host}`)
    }
    catch {}
  }
  return own.has(originHost.toLowerCase())
}
