import { afterAll, describe, expect, it } from 'bun:test'
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { readKeyFile } from '../../app/Support/pool/runtime'
import { tsCloud } from '../../config/cloud'
import { isLinuxArm64, pinnedEngine, trustedBuild } from '../../scripts/pool/deploy'

const provision = readFileSync(resolve(import.meta.dir, '../../scripts/pool/provision.sh'), 'utf8')
const backup = readFileSync(resolve(import.meta.dir, '../../scripts/pool/backup.sh'), 'utf8')
const dir = mkdtempSync(join(tmpdir(), 'searchhq-pool-key-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

describe('the production pool', () => {
  it('is routed to, and reached at, the port it listens on', () => {
    const port = /^readonly PORT=(\d+)$/m.exec(provision)![1]
    const publicPort = /^readonly PUBLIC_PORT=(\d+)$/m.exec(provision)![1]
    const { pool, main, api } = tsCloud.sites!
    expect(pool).toEqual({ domain: 'pool.searchhq.org', proxyTo: `127.0.0.1:${publicPort}` })
    for (const site of [main, api])
      expect(site!.env).toMatchObject({ ZIG_SEARCH_POOL_URL: `http://127.0.0.1:${port}`, ZIG_SEARCH_POOL_ADMIN_KEY_FILE: '/etc/searchhq/pool.key' })
    expect(provision).toContain('readonly ETC=/etc/searchhq\n')
    expect(provision).toContain('$ETC/pool.key')
  })

  it('has a port for the proxy that is not the app\'s, nor the backup\'s', () => {
    const port = (name: string, script: string) => new RegExp(`^(?:readonly )?${name}=(\\d+)$`, 'm').exec(script)![1]!
    expect(new Set([port('PORT', provision), port('PUBLIC_PORT', provision), port('port', backup)]).size).toBe(3)
    expect(provision).toContain('--port $PUBLIC_PORT --admin-port $PORT --trusted-proxies 127.0.0.1 ')
  })

  it('puts an engine back with the options it knows', () => {
    // A unit written straight to its place would start the older engine with the newer one's.
    expect(provision).toContain('cat > "$BIN_DIR/$commit/$UNIT" <<UNIT\n')
    expect(provision).not.toContain('cat > "/etc/systemd/system/$UNIT"')
    expect(provision).toMatch(/^use\(\) \{\n {2}install -m 0644 "\$BIN_DIR\/\$1\/\$UNIT" "\/etc\/systemd\/system\/\$UNIT"$/m)
    expect(provision).toContain('cp "/etc/systemd/system/$UNIT" "$BIN_DIR/$previous/$UNIT"')
  })

  it('is watched where it is installed', () => {
    for (const site of [tsCloud.sites!.main, tsCloud.sites!.api])
      expect(site!.env).toMatchObject({ ZIG_SEARCH_POOL_DATA_PATH: '/data/searchhq/pool', ZIG_SEARCH_POOL_BACKUP_STAMP: '/data/searchhq/backup-ok', SEARCHHQ_RESTORE_STAMP: '/data/searchhq/restore-ok' })
    expect(readFileSync(resolve(import.meta.dir, '../../scripts/pool/restore-drill.sh'), 'utf8')).toContain('readonly STAMP=/data/searchhq/restore-ok\n')
    for (const line of ['readonly HOME_DIR=/data/searchhq\n', 'readonly MOUNT=$HOME_DIR/pool\n', 'readonly STAMP=$HOME_DIR/backup-ok\n'])
      expect(backup).toContain(line)
  })

  it('runs the commit CI tests against', () => {
    expect(pinnedEngine()).toMatch(/^[0-9a-f]{40}$/)
    expect(() => pinnedEngine('ZIG_SEARCH_REF: main')).toThrow('ZIG_SEARCH_REF')
  })

  it('installs only what the main branch of this repository built', () => {
    const commit = 'a'.repeat(40)
    const made = (id: number, over: object = {}, run: object = {}) => ({ id, name: `zig-search-${commit}-linux-arm64`, expired: false, workflow_run: { head_branch: 'main', head_repository_id: 1, repository_id: 1, ...run }, ...over })
    expect(trustedBuild(commit, [made(1), made(3), made(2)])?.id).toBe(3)
    expect(trustedBuild(commit, [made(1), made(9, {}, { head_branch: 'fix' }), made(8, {}, { head_repository_id: 2 }), made(7, { expired: true }), made(6, { name: 'zig-search-other' }), made(5, { workflow_run: null })])?.id).toBe(1)
    expect(trustedBuild(commit, [made(8, {}, { head_repository_id: 2 })])).toBeUndefined()
  })

  it('keeps the newest copies, and the last one of each of the newest days', () => {
    const rule = /awk -v keep="\$KEEP" '([^']+)'/.exec(backup)![1]!
    const names = ['20261226T030000Z', '20261225T200000Z', '20261225T190000Z', '20261225T030000Z', '20261224T210000Z', '20261224T030000Z', '20261223T030000Z'].map(at => `pool-${at}.tar.gz`)
    const { stdout } = Bun.spawnSync(['awk', '-v', 'keep=3', rule], { stdin: Buffer.from(`${names.join('\n')}\n`) })
    expect(stdout.toString().trim().split('\n')).toEqual([names[3]!, names[5]!, names[6]!])
  })

  it('refuses a program for another system', () => {
    const header = new Uint8Array(20)
    header.set([0x7F, 0x45, 0x4C, 0x46, 2])
    header.set([0xB7, 0], 18)
    expect(isLinuxArm64(header)).toBe(true)
    header.set([0x3E, 0], 18)
    expect(isLinuxArm64(header)).toBe(false)
    expect(isLinuxArm64(new Uint8Array())).toBe(false)
  })

  it('never prints the root key and stays valid shell', () => {
    for (const script of ['provision.sh', 'backup.sh', 'restore-drill.sh'])
      expect(Bun.spawnSync(['bash', '-n', resolve(import.meta.dir, '../../scripts/pool', script)]).exitCode, script).toBe(0)
    expect(provision).not.toMatch(/^\s*(echo|cat)\b[^>|]*pool\.(key|env)[^>|]*$/m)
  })
})

describe('the root key file', () => {
  it('is read again until it has a key, then once', () => {
    const path = join(dir, 'pool.key')
    expect(readKeyFile('')).toBe('')
    expect(readKeyFile(path)).toBe('')
    writeFileSync(path, '\n')
    expect(readKeyFile(path)).toBe('')
    writeFileSync(path, 'first-key\n')
    chmodSync(path, 0o600)
    expect(readKeyFile(path)).toBe('first-key')
    rmSync(path)
    expect(readKeyFile(path)).toBe('first-key')
  })
})
