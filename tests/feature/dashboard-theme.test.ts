import { describe, expect, it } from 'bun:test'
import { resolve } from 'node:path'
import { paletteFor } from '@stacksjs/stx/native/desktop'
import { loadStxConfig, renderTemplate } from '@stacksjs/stx'
import { THEME_COOKIES, THEME_DEFAULTS, THEME_SELECTORS } from '../../app/Support/web-theme'

/**
 * The dashboard's Rex theme (#2): the head prints the pair a signed-in person
 * picked, from their cookies, before the first paint; the account page lists
 * the whole catalog; and the marketing site keeps the SearchHQ brand.
 *
 * Pages render the way the views server renders them for a request, with the
 * request's cookies in the context. Who may open a dashboard page at all is
 * tests/http/pages.test.ts.
 */

async function render(view: string, cookies: Record<string, string> = {}): Promise<string> {
  return renderTemplate(resolve('resources/views', view), { options: await loadStxConfig(process.cwd()), context: { cookies } })
}

/** The printed theme stylesheet, or '' when the page has none. */
function themeStyle(html: string): string {
  return html.match(/<style data-searchhq-theme>([\s\S]*?)<\/style>/)?.[1] ?? ''
}

const chosen = {
  [THEME_COOKIES.light]: 'glacier-mint',
  [THEME_COOKIES.dark]: 'abyssal-trench',
  'auth-token': 'a-session',
}

describe('dashboard theme', () => {
  it('prints the theme a signed-in person chose on a dashboard page', async () => {
    const html = await render('dashboard/index.stx', chosen)
    const css = themeStyle(html)
    expect(css).toContain(`${THEME_SELECTORS.light} { color-scheme: light; --shq-color-fg: ${paletteFor('light', 'glacier-mint').content};`)
    expect(css).toContain(`${THEME_SELECTORS.dark} { color-scheme: dark; --shq-color-fg: ${paletteFor('dark', 'abyssal-trench').content};`)
    // The browser bar matches the chosen pair.
    expect(html).toContain(`data-light="${paletteFor('light', 'glacier-mint').backgroundHex}" data-dark="${paletteFor('dark', 'abyssal-trench').backgroundHex}"`)
  }, 60_000)

  it('prints the SearchHQ defaults when nothing was chosen or a cookie was tampered with', async () => {
    for (const cookies of [{}, { [THEME_COOKIES.dark]: '</style><script>alert(1)</script>' }]) {
      const html = await render('dashboard/index.stx', cookies)
      const css = themeStyle(html)
      expect(css).toContain(`--shq-color-fg: ${paletteFor('light', THEME_DEFAULTS.light).content};`)
      expect(css).toContain(`--shq-color-fg: ${paletteFor('dark', THEME_DEFAULTS.dark).content};`)
      expect(html).not.toContain('alert(1)')
    }
  }, 60_000)

  it('lists all 41 themes on the account page with the defaults marked', async () => {
    const html = await render('dashboard/account.stx')
    const section = html.slice(html.indexOf('id="appearance"'))
    expect(section).toContain('action="/api/theme"')
    expect(section).toContain('<input type="hidden" name="scheme" value="light">')
    expect(section).toContain('<input type="hidden" name="scheme" value="dark">')
    const ids = [...section.matchAll(/name="theme" value="([a-z-]+)"/g)].map(m => m[1])
    expect(ids).toHaveLength(41)
    expect(new Set(ids).size).toBe(41)
    // The defaults come first in each group and are the ones marked.
    const light = section.slice(0, section.indexOf('name="scheme" value="dark"'))
    const dark = section.slice(section.indexOf('name="scheme" value="dark"'))
    expect(light.match(/name="theme" value="([a-z-]+)"/)?.[1]).toBe(THEME_DEFAULTS.light)
    expect(dark.match(/name="theme" value="([a-z-]+)"/)?.[1]).toBe(THEME_DEFAULTS.dark)
    expect(section.match(/>Default</g)).toHaveLength(2)
    expect(section.match(/aria-pressed="true"/g)).toHaveLength(2)
    expect(section).toMatch(new RegExp(`value="${THEME_DEFAULTS.light}"[^>]*aria-pressed="true"`))
    expect(section).toMatch(new RegExp(`value="${THEME_DEFAULTS.dark}"[^>]*aria-pressed="true"`))
    // System, Light and Dark are the site's own colour mode control.
    expect(section).toContain('aria-label="Colour mode"')
  }, 60_000)

  it('marks the person\'s own choice on the account page', async () => {
    const html = await render('dashboard/account.stx', chosen)
    const section = html.slice(html.indexOf('id="appearance"'))
    expect(section).toMatch(/value="glacier-mint"[^>]*aria-pressed="true"/)
    expect(section).toMatch(/value="abyssal-trench"[^>]*aria-pressed="true"/)
    expect(section).toMatch(new RegExp(`value="${THEME_DEFAULTS.dark}"[^>]*aria-pressed="false"`))
    expect(section).toContain(`data-theme-current="dark">${paletteFor('dark', 'abyssal-trench').name}<`)
  }, 60_000)

  it('leaves the marketing home page on the SearchHQ brand, whatever the cookies say', async () => {
    const html = await render('index.stx', chosen)
    expect(html).not.toContain('data-searchhq-theme')
    expect(html).not.toContain('data-area="dashboard"')
    expect(html).not.toContain(paletteFor('dark', 'abyssal-trench').backgroundHex)
  }, 60_000)
})
