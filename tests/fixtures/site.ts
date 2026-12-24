import { existsSync, readFileSync } from 'node:fs'
import { refreshDatabase } from '@stacksjs/testing/database'

/**
 * The servers are the production ones (`NODE_ENV=production`: minified client
 * code, no debug bar), the site and the API it proxies sign-in to, as
 * config/cloud.ts runs them, started here on free ports on demand. They run as `APP_ENV=staging`,
 * a deployed environment that is not production: the `.env` a checkout or CI
 * job has says `development`, and the stx server takes either variable naming
 * a development environment as development, so it would otherwise serve the
 * development page (the hot-reload client, unfingerprinted assets) instead of
 * the one a visitor receives. They run on this suite's
 * own throwaway database, migrated here, so the pages read real (empty)
 * tables and the dashboard has a member to sign in. `NODE_ENV=production`
 * makes Bun and the env layer read `.env.production` too; without its private
 * key every value there stays encrypted and unused, and the run refuses to
 * start where that key is at hand.
 */

const servers: ReturnType<typeof Bun.spawn>[] = []

function freePort(): number {
  const probe = Bun.listen({ hostname: '127.0.0.1', port: 0, socket: { data() {} } })
  const port = probe.port
  probe.stop(true)
  return port
}

function spawnServer(entry: string, env: Record<string, string>): ReturnType<typeof Bun.spawn> {
  // Its own process group, so the server and anything it spawns go together.
  const server = Bun.spawn(['bun', entry], {
    env: { ...Bun.env, NODE_ENV: 'production', APP_ENV: 'staging', APP_DEBUG: 'false', ...env },
    stdout: 'ignore',
    stderr: 'pipe',
    detached: true,
  })
  servers.push(server)
  return server
}

/** Waits until `url` answers as `ready` says, failing early when a server exits. */
async function answering(url: string, ready = (status: number): boolean => status < 500): Promise<void> {
  const deadline = Date.now() + 90_000
  while (Date.now() < deadline) {
    for (const server of servers) {
      if (server.exitCode !== null)
        throw new Error(`A server exited with ${server.exitCode}: ${await new Response(server.stderr as ReadableStream).text()}`)
    }
    try {
      if (ready((await fetch(url, { redirect: 'manual' })).status))
        return
    }
    catch {
      // Not listening yet.
    }
    await Bun.sleep(250)
  }
  throw new Error(`${url} did not answer within 90 seconds.`)
}

export async function startServers(): Promise<string> {
  if (Bun.env.APP_ENV === 'production')
    throw new Error('Refusing to start a server with APP_ENV=production: the budgets run against local data.')
  if (Bun.env.DOTENV_PRIVATE_KEY_PRODUCTION || (existsSync('.env.keys') && /^DOTENV_PRIVATE_KEY_PRODUCTION=/m.test(readFileSync('.env.keys', 'utf8'))))
    throw new Error('Refusing to start a server that could decrypt .env.production: the budgets run against local data.')
  // The suite's database is migrated on first use; the servers use it before this process does.
  await refreshDatabase()
  const port = freePort()
  const apiPort = freePort()
  spawnServer('node_modules/@stacksjs/actions/dist/serve/api.js', { PORT: String(apiPort), HOST: '127.0.0.1' })
  spawnServer('node_modules/@stacksjs/buddy/dist/serve-entry.js', { PORT: String(port), PORT_API: String(apiPort), API_URL: `http://127.0.0.1:${apiPort}` })
  // Any answer from the API means it is listening; the site must render.
  await answering(`http://127.0.0.1:${apiPort}/`, () => true)
  const url = `http://127.0.0.1:${port}`
  await answering(url)
  return url
}

export function stopServers(): void {
  for (const server of servers.splice(0)) {
    try {
      process.kill(-server.pid, 'SIGKILL')
    }
    catch {
      // Already gone.
    }
  }
}

/** A double-submit CSRF pair, as the browser sends with every form post. */
const csrf = crypto.randomUUID().replaceAll('-', '')
const FORM_HEADERS = { 'Content-Type': 'application/json', 'Accept': 'application/json', 'Cookie': `X-CSRF-Token=${csrf}`, 'X-CSRF-Token': csrf }

/** Registers a member through the real form and returns its session cookie, `auth-token=…`. */
export async function signUp(base: string): Promise<string> {
  const password = `Pb1!${crypto.randomUUID()}`
  const res = await fetch(new URL('/register', base), {
    method: 'POST',
    headers: FORM_HEADERS,
    body: JSON.stringify({
      name: 'Site Tester',
      email: `site-${crypto.randomUUID()}@searchhq.test`,
      password,
      password_confirmation: password,
      terms_accepted: true,
      _hp: '',
      _renderedMs: 10_000,
    }),
  })
  const cookie = res.headers.getSetCookie().find(line => line.startsWith('auth-token='))
  if (res.status !== 200 || !cookie)
    throw new Error(`Registering a member answered ${res.status}: ${await res.text()}`)
  return cookie.split(';')[0]!
}
