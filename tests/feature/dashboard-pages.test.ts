import { describe, expect, it } from 'bun:test'
import { resolve } from 'node:path'
import { loadStxConfig, renderTemplate } from '@stacksjs/stx'
import { KEY_ACTIONS, KEY_TYPES } from '../../app/Support/apiKeys'
import auth from '../../config/auth'
import searchhq from '../../config/searchhq'
import { accountApi, onRenamed, renamed, roleSentence, settingsApi } from '../../resources/components/SettingsApi'
import { dashboardGroups } from '../../resources/data/navigation'

/**
 * The dashboard pages: each renders inside the dashboard layout, is closed
 * to anyone signed out, and offers what the API behind it accepts. What the
 * API does with each request is tests/feature/accounts.
 */

const PAGES = ['index', 'projects', 'collections', 'playground', 'relevance', 'aliases', 'analytics', 'keys', 'clusters', 'billing', 'members', 'audit', 'settings'] as const

async function source(name: string): Promise<string> {
  return Bun.file(resolve('resources/views/dashboard', `${name}.stx`)).text()
}

async function render(name: string): Promise<string> {
  return renderTemplate(resolve('resources/views/dashboard', `${name}.stx`), { options: await loadStxConfig(process.cwd()) })
}

describe('dashboard pages', () => {
  it('has a page for every link in the dashboard navigation', () => {
    const hrefs = dashboardGroups.flatMap(group => group.links.map(link => link.href))
    expect(hrefs.map(href => href === '/dashboard' ? 'index' : href.replace('/dashboard/', '')).sort()).toEqual([...PAGES].sort())
  })

  it('renders each page in the dashboard layout, never indexed, with its link marked current', async () => {
    for (const name of PAGES) {
      const html = await render(name)
      const href = name === 'index' ? '/dashboard' : `/dashboard/${name}`
      expect(html, name).toContain('data-area="dashboard"')
      expect(html, name).toMatch(/<meta name="robots" content="noindex/)
      expect(html, name).toContain('aria-label="Dashboard navigation"')
      expect(html, name).toMatch(new RegExp(`href="${href}"[^>]*aria-current="page"`))
      expect(html.split('<h1').length - 1, name).toBe(1)
    }
  }, 120_000)

  it('has an account page, linked from the user menu and not from the navigation', async () => {
    const html = await render('account')
    expect(html).toContain('data-area="dashboard"')
    expect(html).toMatch(/<meta name="robots" content="noindex/)
    expect(html.split('<h1').length - 1).toBe(1)
    expect(html).toContain('href="/dashboard/account"')
    expect(html).toContain(`minlength="${auth.passwordPolicy.minLength}"`)
  }, 60_000)

  it('has a page to print an invoice, reached from Billing', async () => {
    const html = await render('invoice')
    expect(html).toContain('data-area="dashboard"')
    expect(html.split('<h1').length - 1).toBe(1)
    expect(html).toMatch(/href="\/dashboard\/billing"[^>]*aria-current="page"/)
    expect(await source('billing')).toContain('/dashboard/invoice?id=')
  }, 60_000)

  it('offers the three key types and every action a scoped key can hold', async () => {
    const html = await render('keys')
    for (const type of KEY_TYPES)
      expect(html, type).toContain(`name="key-type" value="${type}"`)
    const page = await source('keys')
    for (const action of KEY_ACTIONS)
      expect(page, action).toContain(`'${action}':`)
    // The server unrolls these loops, and each row's bindings still read
    // browser state: which actions are ticked, which overlap is chosen.
    for (const action of KEY_ACTIONS)
      expect(html, action).toContain(`:checked="form().actions.includes('${action}')" @change="toggleAction('${action}', $event)"`)
    for (const seconds of searchhq.keys.rotationOverlapChoices)
      expect(html, `${seconds}`).toContain(`:selected="rotationOverlap() === ${seconds}"`)
    expect(html).toContain(`${searchhq.keys.maxPerProject}`)
  })

  it('shows what each role can do from the same matrix the API checks', async () => {
    const html = await render('members')
    for (const role of auth.teams.roles)
      expect(html.toLowerCase(), role).toContain(role)
    const page = await source('members')
    for (const permission of Object.keys(searchhq.teamPermissions))
      expect(page, permission).toContain(`'${permission}':`)
    expect([...auth.teams.managers].sort()).toEqual([...searchhq.teamPermissions['members.manage']].sort())
  })

  it('sends the team requests the routes define', () => {
    expect(settingsApi.teamContext()).toEqual({ method: 'GET', path: '/api/team' })
    expect(settingsApi.teamSettings()).toEqual({ method: 'GET', path: '/api/team/settings' })
    expect(settingsApi.updateTeamSettings({ default_project: null })).toEqual({ method: 'PATCH', path: '/api/team/settings', body: { default_project: null } })
    expect(settingsApi.renameTeam(7, 'Acme')).toEqual({ method: 'PATCH', path: '/api/teams/7', body: { name: 'Acme' } })
    expect(settingsApi.switchTeam(7)).toEqual({ method: 'POST', path: '/api/teams/7/switch', body: {} })
  })
  it('sends the account requests the framework defines', async () => {
    const routes = await Bun.file(resolve('node_modules/@stacksjs/defaults/routes/auth.ts')).text()
    const requests = [accountApi.me(), accountApi.rename('Ada'), accountApi.changePassword('a', 'b', 'b'), accountApi.changeEmail('a@example.test', 'a'), accountApi.sessions(), accountApi.signOutEverywhere(), accountApi.twoFactor(), accountApi.startTwoFactor(), accountApi.enableTwoFactor('123456'), accountApi.disableTwoFactor('a'), accountApi.newRecoveryCodes('123456')]
    for (const { method, path } of requests)
      expect(routes, path).toContain(`route.${method.toLowerCase()}('${path}'`)
    expect(accountApi.endSession('a/b')).toEqual({ method: 'DELETE', path: '/me/sessions/a%2Fb' })
    expect(accountApi.changePassword('old', 'new', 'again').body).toEqual({ current_password: 'old', password: 'new', password_confirmation: 'again' })
  })

  it('tells the rest of the page about a new name until it stops listening', () => {
    const heard: string[] = []
    const stop = onRenamed('team', name => heard.push(name))
    renamed('person', 'Ada')
    renamed('team', 'Acme')
    stop()
    renamed('team', 'Later')
    expect(heard).toEqual(['Acme'])
  })

  it('says each role in a sentence', () => {
    expect(['owner', 'admin', 'billing', 'member', 'viewer'].map(roleSentence)).toEqual(['an owner', 'an admin', 'a billing member', 'a member', 'a viewer'])
  })
})
