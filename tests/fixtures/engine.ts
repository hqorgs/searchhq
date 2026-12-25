import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'

/**
 * A real zig-search for the tests: ZIG_SEARCH_BIN, else the one on PATH, else
 * a build in the checkout beside this one. CI installs it
 * (.github/workflows/ci.yml), and there a missing engine is a failure, never a
 * skip: the in-memory engine alone has hidden broken integrations before.
 */
export const ENGINE_BIN = [process.env.ZIG_SEARCH_BIN, Bun.which('zig-search'), join(homedir(), 'Code/Libraries/zig-search/zig-out/bin/zig-search')]
  .find(path => path && existsSync(path)) ?? ''

if (!ENGINE_BIN && process.env.CI)
  throw new Error('No zig-search binary: set ZIG_SEARCH_BIN or put zig-search on PATH.')

export interface EngineNode { url: string, publicUrl: string, adminKey: string, dataDir: string, stop: () => Promise<void> }

const given = new Set<number>()

/**
 * Ask the system for free ports rather than guessing them, and never give one
 * out twice: on Linux two engines on one port both start, and each answers some
 * of the requests meant for the other.
 */
async function freePorts(count: number): Promise<number[]> {
  const ports: number[] = []
  while (ports.length < count) {
    const probe = Bun.serve({ port: 0, fetch: () => new Response() })
    const port = probe.port!
    await probe.stop(true)
    if (given.has(port))
      continue
    given.add(port)
    ports.push(port)
  }
  return ports
}

/**
 * `url` is where the app reaches it, with the root key. `publicUrl` is where
 * customers do, on a port of its own when `split`, as in production
 * (scripts/pool/provision.sh), and otherwise the same.
 */
export async function startEngine({ split = false } = {}): Promise<EngineNode> {
  const dataDir = mkdtempSync(join(tmpdir(), 'searchhq-engine-'))
  const [port, publicPort] = await freePorts(2) as [number, number]
  const adminKey = 'searchhq-test-root-key'
  const url = `http://127.0.0.1:${port}`
  const publicUrl = split ? `http://127.0.0.1:${publicPort}` : url
  const ports = split ? ['--port', String(publicPort), '--admin-port', String(port), '--trusted-proxies', '127.0.0.1'] : ['--port', String(port)]
  const proc = Bun.spawn([ENGINE_BIN, 'serve', dataDir, '--host', '127.0.0.1', ...ports, '--threads', '1', '--no-sync'], {
    env: { ...process.env, ZIG_SEARCH_ADMIN_KEY: adminKey },
    stdout: 'ignore',
    stderr: 'ignore',
  })
  const stop = async () => {
    proc.kill('SIGKILL')
    await proc.exited
    rmSync(dataDir, { recursive: true, force: true })
  }
  // It starts in milliseconds; a busy machine may take seconds to run it at all.
  const deadline = Date.now() + 20_000
  while (Date.now() < deadline) {
    const answers = await Promise.all([url, publicUrl].map(at => fetch(`${at}/health`).then(res => res.ok, () => false)))
    if (answers.every(Boolean))
      return { url, publicUrl, adminKey, dataDir, stop }
    await Bun.sleep(50)
  }
  await stop()
  throw new Error(`zig-search did not answer on ${url}`)
}
