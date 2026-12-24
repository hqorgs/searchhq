import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { dashboardGroups } from '../../resources/data/navigation'
import { signUp, startServers, stopServers } from '../fixtures/site'

/** Who each page lets in, asked of the running site the way a browser does. */
describe('pages', () => {
  let base = ''
  let member = ''
  const dashboard = dashboardGroups.flatMap(group => group.links.map(link => link.href))

  const get = (path: string, cookie?: string) => fetch(new URL(path, base), { redirect: 'manual', headers: { Accept: 'text/html', ...(cookie ? { Cookie: cookie } : {}) } })
  const sentTo = (res: Response) => {
    const location = res.headers.get('location')
    return location ? new URL(location, base) : null
  }

  beforeAll(async () => {
    base = await startServers()
    member = await signUp(base)
  }, 120_000)

  afterAll(stopServers)

  it('sends a visitor from every dashboard page to sign in', async () => {
    expect(dashboard.length).toBeGreaterThan(8)
    for (const path of dashboard) {
      const res = await get(path)
      expect(res.status, path).toBe(302)
      expect(sentTo(res)?.pathname, path).toBe('/login')
      // Not one byte of the page itself.
      expect(await res.text(), path).not.toContain('<main')
    }
  })

  it('sends a visitor with a made-up session to sign in too', async () => {
    const res = await get('/dashboard', 'auth-token=not-a-real-token')
    expect([res.status, sentTo(res)?.pathname]).toEqual([302, '/login'])
  })

  it('opens every dashboard page to a member', async () => {
    for (const path of dashboard)
      expect((await get(path, member)).status, path).toBe(200)
  })

  it('opens the public pages to everybody', async () => {
    for (const path of ['/', '/pricing', '/docs', '/login', '/register', '/forgot-password', '/privacy', '/terms', '/status', '/changelog', '/changelog.xml', '/robots.txt', '/sitemap.xml'])
      expect((await get(path)).status, path).toBe(200)
  })

  it('only holds inline scripts its content policy lets run', async () => {
    for (const path of ['/', '/pricing', '/docs', '/demo', '/login', '/nope', ...dashboard]) {
      const res = await get(path, member)
      const policy = res.headers.get('content-security-policy') ?? ''
      expect(policy, path).toContain('script-src \'self\' \'sha256-')
      expect(policy, path).not.toContain('unsafe-eval')
      const inline = [...(await res.text()).matchAll(/<script(?![^>]*\bsrc=)(?![^>]*type="(?:application|text)\/(?!javascript))[^>]*>([\s\S]*?)<\/script>/g)]
      for (const [, code] of inline)
        expect(policy, `${path}: ${code!.slice(0, 80)}`).toContain(`'sha256-${new Bun.CryptoHasher('sha256').update(code!).digest('base64')}'`)
    }
  })

  it('answers 404 for a page that does not exist', async () => {
    for (const path of ['/nope', '/docs/nope', '/compare/nope', '/features/nope'])
      expect((await get(path)).status, path).toBe(404)
  })
})
