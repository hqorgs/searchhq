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

export interface EngineNode { url: string, adminKey: string, dataDir: string, stop: () => Promise<void> }

export async function startEngine(): Promise<EngineNode> {
  const dataDir = mkdtempSync(join(tmpdir(), 'searchhq-engine-'))
  // Ask the system for a free port rather than guessing one.
  const probe = Bun.serve({ port: 0, fetch: () => new Response() })
  const { port } = probe
  await probe.stop(true)
  const adminKey = 'searchhq-test-root-key'
  const url = `http://127.0.0.1:${port}`
  const proc = Bun.spawn([ENGINE_BIN, 'serve', dataDir, '--host', '127.0.0.1', '--port', String(port), '--threads', '1', '--no-sync'], {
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
    if (await fetch(`${url}/health`).then(res => res.ok, () => false))
      return { url, adminKey, dataDir, stop }
    await Bun.sleep(50)
  }
  await stop()
  throw new Error(`zig-search did not answer on ${url}`)
}
