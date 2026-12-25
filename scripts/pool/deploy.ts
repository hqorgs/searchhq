#!/usr/bin/env bun
/**
 * Put the zig-search commit CI tests against on the production host, as the
 * shared pool behind https://pool.searchhq.org (provision.sh says how it runs
 * there). Separate from the app's deploy on purpose: a release of the site must
 * not restart the engine, and two engines must never share one data directory.
 *
 * Usage:
 *   bun run scripts/pool/deploy.ts                  # the build GitHub made of it (engine.yml), needs gh
 *   bun run scripts/pool/deploy.ts --binary <path>  # a build of your own
 */
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { tsCloud } from '../../config/cloud'

const ROOT = resolve(import.meta.dir, '../..')

/** The commit the contract tests run against, so production never runs another. */
export function pinnedEngine(workflow = readFileSync(join(ROOT, '.github/workflows/ci.yml'), 'utf8')): string {
  const commit = /^\s*ZIG_SEARCH_REF:\s*([0-9a-f]{40})\s*$/m.exec(workflow)?.[1]
  if (!commit)
    throw new Error('.github/workflows/ci.yml names no ZIG_SEARCH_REF.')
  return commit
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

const REPOSITORY = 'hqorgs/searchhq'

interface ArtifactRun { head_branch: string, head_repository_id: number, repository_id: number }

interface Artifact { id: number, name: string, expired: boolean, workflow_run: ArtifactRun | null }

/**
 * The newest build of a commit made from this repository's own main branch.
 * Artifacts are found by name, and a pull request, from a fork too, may upload
 * one under any name.
 */
export function trustedBuild(commit: string, artifacts: Artifact[]): Artifact | undefined {
  return artifacts
    .filter((artifact) => {
      const run = artifact.workflow_run
      return artifact.name === `zig-search-${commit}-linux-arm64` && !artifact.expired
        && run?.head_branch === 'main' && run.head_repository_id === run.repository_id
    })
    .sort((a, b) => b.id - a.id)[0]
}

async function gh(path: string): Promise<Response> {
  const child = Bun.spawn(['gh', 'api', path], { stdin: 'ignore', stdout: 'pipe', stderr: 'inherit' })
  const answer = await new Response(child.stdout).arrayBuffer()
  if (await child.exited !== 0)
    throw new Error(`gh api ${path} exited with ${child.exitCode}`)
  return new Response(answer)
}

/** Download the build of `commit` that .github/workflows/engine.yml kept. */
async function download(commit: string, dir: string): Promise<string> {
  const { artifacts } = await (await gh(`repos/${REPOSITORY}/actions/artifacts?name=zig-search-${commit}-linux-arm64&per_page=100`)).json() as { artifacts: Artifact[] }
  const build = trustedBuild(commit, artifacts)
  if (!build)
    throw new Error(`GitHub has no build of zig-search ${commit.slice(0, 7)} from main. Run the Engine workflow there, or pass --binary.`)
  const zip = join(dir, 'engine.zip')
  await Bun.write(zip, await gh(`repos/${REPOSITORY}/actions/artifacts/${build.id}/zip`))
  await run(['unzip', '-q', zip, 'zig-search', '-d', dir])
  return join(dir, 'zig-search')
}

async function main(): Promise<void> {
  const at = process.argv.indexOf('--binary')
  const commit = pinnedEngine()
  const host = tsCloud.ssh?.hosts?.[0]
  if (!host || typeof host === 'string' || !host.user)
    throw new Error('config/cloud.ts names no SSH host.')
  const scratch = mkdtempSync(join(tmpdir(), 'searchhq-pool-'))
  try {
    const binary = at >= 0 ? resolve(process.argv[at + 1] ?? '') : await download(commit, scratch)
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
      await run(['scp', '-q', ...options, join(import.meta.dir, 'backup.sh'), `${login}:${remote}/backup.sh`])
      await run(['scp', '-q', ...options, join(import.meta.dir, 'restore-drill.sh'), `${login}:${remote}/restore-drill.sh`])
      const rotate = process.argv.includes('--rotate-key') ? ' --rotate-key' : ''
      await run(['ssh', ...options, login, `sudo -n bash ${remote}/provision.sh ${commit} ${remote}/zig-search${rotate}`])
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
