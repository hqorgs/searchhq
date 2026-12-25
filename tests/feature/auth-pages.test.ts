import { describe, expect, it } from 'bun:test'
import { resolve } from 'node:path'
import { config } from '@stacksjs/config'
import { loadStxConfig, renderTemplate } from '@stacksjs/stx'

/**
 * Sign-in and sign-up, and how the rest of the site treats someone who is
 * signed in. Both forms are the framework's; what is ours is where they sit
 * (the marketing layout), where they land (the dashboard, not the home page a
 * signed-in person has no use for) and that the marketing header then offers
 * the dashboard instead of asking them to sign in again.
 */

const view = (path: string): string => resolve('resources', path)
const source = async (path: string): Promise<string> => Bun.file(view(path)).text()

describe('sign-in and sign-up pages', () => {
  it('lands on the dashboard when no return address was given', async () => {
    expect(await source('views/login.stx')).toContain('<LoginDashboard default-redirect="/dashboard"')
    expect(await source('views/register.stx')).toContain('<RegisterDashboard default-redirect="/dashboard"')
  })

  it('renders each on the marketing layout, not indexed', async () => {
    const options = await loadStxConfig(process.cwd())
    for (const name of ['login', 'register', 'forgot-password', 'password/reset/[token]']) {
      const html = await renderTemplate(view(`views/${name}.stx`), { options })
      expect(html, name).toContain('site-header')
      expect(html, name).toContain('noindex')
      expect(html, name).toContain('<form')
    }
  })

  it('keeps self-serve registration, passkeys, remember-me sessions, and OAuth proxy enabled', async () => {
    expect(config.dashboard?.selfRegistration).toBe(true)
    expect(config.auth?.passkeys?.enabled).toBe(true)
    expect(config.auth?.browserSession?.baselineLifetime).toBe(7 * 24 * 60 * 60 * 1000)
    expect(config.auth?.browserSession?.rememberedLifetime).toBe(30 * 24 * 60 * 60 * 1000)
    expect(config.server?.proxy?.prefixes).toContain('/auth/')
    expect(config.auth?.admins).toContain('chris@stacksjs.com')

    const options = await loadStxConfig(process.cwd())
    const loginHtml = await renderTemplate(view('views/login.stx'), { options })
    expect(loginHtml).not.toContain('Set up your admin panel')
    expect(loginHtml).toContain('href="/register"')
    expect(loginHtml).toContain('data-auth-passkey')
  })

  it('does not tell search engines a reset link\'s address', async () => {
    const html = await renderTemplate(view('views/password/reset/[token].stx'), { options: await loadStxConfig(process.cwd()), context: { params: { token: 'secret-token' } } })
    expect(html).not.toContain('rel="canonical"')
  })
})

describe('the page for an address that has none', () => {
  it('sits on the marketing layout, with one <main> and somewhere to go', async () => {
    const html = await renderTemplate(view('views/errors/404.stx'), { options: await loadStxConfig(process.cwd()) })
    expect(html).toContain('site-header')
    expect(html).toContain('noindex')
    expect(html.match(/<main\b/g)).toHaveLength(1)
    for (const href of ['/docs', '/features', '/migrate', '/dashboard', '/'])
      expect(html).toContain(`href="${href}"`)
  })
})

describe('the marketing header for someone signed in', () => {
  it('offers the dashboard, hidden until the session is confirmed', async () => {
    const header = await source('components/SiteHeader.stx')
    const dashboardLinks = header.match(/<a :show="signedIn\(\)" style="display: none" href="\/dashboard"/g) ?? []
    // One in the bar, one in the drawer.
    expect(dashboardLinks).toHaveLength(2)
    expect(header.match(/<a :show="!signedIn\(\)" href="\/(?:login|register)"/g) ?? []).toHaveLength(4)
  })

  it('asks the server only when the dashboard left its hint, under one name', async () => {
    const header = await source('components/SiteHeader.stx')
    const topbar = await source('components/AppTopbar.stx')
    const name = /const SIGNED_IN_HINT = '([^']+)'/
    expect(header.match(name)?.[1]).toBe('searchhq:signed-in')
    expect(topbar.match(name)?.[1]).toBe(header.match(name)?.[1])
    expect(topbar).toContain('localStorage.setItem(SIGNED_IN_HINT')
    expect(topbar).toContain('localStorage.removeItem(SIGNED_IN_HINT')
    // The request sits behind the hint: a first-time visitor costs none.
    expect(header.indexOf('localStorage.getItem(SIGNED_IN_HINT)')).toBeGreaterThan(-1)
    expect(header.indexOf('localStorage.getItem(SIGNED_IN_HINT)')).toBeLessThan(header.indexOf('fetch(\'/me\''))
  })
})

describe('audit entries nobody signed in made', () => {
  it('names the actor System, never Unknown', async () => {
    const page = await source('views/dashboard/audit.stx')
    expect(page).not.toContain('\'Unknown\'')
    expect(page).toContain('return \'System\'')
  })
})
