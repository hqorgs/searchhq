#!/usr/bin/env bun
/**
 * Put the zig-search commit CI tests against on the production host, as the
 * shared pool behind https://pool.searchhq.org (provision.sh says how it runs
 * there). Separate from the app's deploy on purpose: a release of the site must
 * not restart the engine, and two engines must never share one data directory.
 *
 * Usage:
 *   bun run scripts/pool/deploy.ts                  # builds it, needs the Zig CI uses
 *   bun run scripts/pool/deploy.ts --binary <path>  # a build of that commit
 */
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { tsCloud } from '../../config/cloud'

const ROOT = resolve(import.meta.dir, '../..')
const TARGET = 'aarch64-linux-musl'

/** The commit the contract tests run against, so production never runs another. */
export function pinnedEngine(workflow = readFileSync(join(ROOT, '.github/workflows/ci.yml'), 'utf8')): { commit: string, zig: string } {
  const commit = /^\s*ZIG_SEARCH_REF:\s*([0-9a-f]{40})\s*$/m.exec(workflow)?.[1]
  const zig = /^\s*ZIG_SEARCH_ZIG:\s*(\S+)\s*$/m.exec(workflow)?.[1]
  if (!commit || !zig)
    throw new Error('.github/workflows/ci.yml names no ZIG_SEARCH_REF and ZIG_SEARCH_ZIG.')
  return { commit, zig }
}

/** Whether a file is a static program for 64-bit ARM Linux, which is what the host runs. */
export function isLinuxArm64(bytes: Uint8Array): boolean {
  const elf = [0x7F, 0x45, 0x4C, 0x46].every((byte, at) => bytes[at] === byte)
  return elf && bytes[4] === 2 && bytes[18] === 0xB7 && bytes[19] === 0
}

async function run(command: string[], cwd = ROOT): Promise<void> {
  const child = Bun.spawn(command, { cwd, stdin: 'ignore', stdout: 'inherit', stderr: 'inherit' })
  if (await child.exited !== 0)
    throw new Error(`${command[0]} exited with ${child.exitCode}`)
}

async function build(commit: string, zig: string, dir: string): Promise<string> {
  const found = Bun.spawnSync(['zig', 'version']).stdout.toString().trim()
  if (found !== zig)
    throw new Error(`zig-search ${commit.slice(0, 7)} builds with Zig ${zig}, and this is ${found || 'not installed'}. Pass --binary to use a build of your own.`)
  await run(['git', 'init', '-q', dir])
  await run(['git', 'fetch', '-q', '--depth', '1', 'https://github.com/zig-utils/zig-search.git', commit], dir)
  await run(['git', 'checkout', '-q', 'FETCH_HEAD'], dir)
  await run(['zig', 'build', '-Doptimize=fast', `-Dtarget=${TARGET}`, '-j1'], dir)
  return join(dir, 'zig-out/bin/zig-search')
}

async function main(): Promise<void> {
  const at = process.argv.indexOf('--binary')
  const { commit, zig } = pinnedEngine()
  const host = tsCloud.ssh?.hosts?.[0]
  if (!host || typeof host === 'string' || !host.user)
    throw new Error('config/cloud.ts names no SSH host.')
  const scratch = mkdtempSync(join(tmpdir(), 'searchhq-pool-'))
  try {
    const binary = at >= 0 ? resolve(process.argv[at + 1] ?? '') : await build(commit, zig, scratch)
    if (!existsSync(binary) || !isLinuxArm64(readFileSync(binary)))
      throw new Error(`${binary} is not a Linux arm64 program.`)

    // The host's key is pinned, as it is for the app's own deploy.
    const options = ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=15', '-o', 'StrictHostKeyChecking=yes', '-o', `UserKnownHostsFile=${join(ROOT, 'storage/cloud/ssh/known_hosts')}`]
    const login = `${host.user}@${host.host}`
    const remote = `/tmp/searchhq-pool-${crypto.randomUUID()}`
    await run(['ssh', ...options, login, `mkdir -m 700 ${remote}`])
    try {
      await run(['scp', '-q', ...options, binary, `${login}:${remote}/zig-search`])
      await run(['scp', '-q', ...options, join(import.meta.dir, 'provision.sh'), `${login}:${remote}/provision.sh`])
      await run(['ssh', ...options, login, `sudo -n bash ${remote}/provision.sh ${commit} ${remote}/zig-search`])
    }
    finally {
      await run(['ssh', ...options, login, `rm -r ${remote}`])
    }
  }
  finally {
    rmSync(scratch, { recursive: true, force: true })
  }
}

if (import.meta.main)
  await main()
