import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve, sep } from 'node:path'
import process from 'node:process'
import { sendOpsAlert } from './opsAlerts'

export interface BackupDrillResult {
  ok: boolean
  collection: string
  indexedDocuments: number
  restoredDocuments: number
  snapshotFiles: number
  verifiedChecksums: number
  searchVerified: boolean
  durationMs: number
}

/** Two ports nothing listens on, asked of the system rather than guessed. */
async function freePorts(): Promise<[number, number]> {
  const probes = [0, 0].map(() => Bun.serve({ port: 0, hostname: '127.0.0.1', fetch: () => new Response() }))
  const ports = probes.map(probe => Number(probe.port))
  await Promise.all(probes.map(probe => probe.stop(true)))
  return [ports[0]!, ports[1]!]
}

async function waitHealthy(url: string, attempts = 60): Promise<void> {
  for (let i = 0; i < attempts; i++) {
    try {
      const r = await fetch(`${url}/health`, { signal: AbortSignal.timeout(2_000) })
      if (r.ok)
        return
    }
    catch {}
    await Bun.sleep(50)
  }
  throw new Error(`zig-search server at ${url} did not become healthy`)
}

/**
 * End-to-end backup and restore drill against the real `zig-search` binary:
 * 1. Spawns primary node, creates a collection, indexes test documents.
 * 2. Takes a hard-link snapshot via `POST /v1/collections/{name}/snapshot`.
 * 3. Verifies SHA-256 checksums of every file listed in the snapshot response.
 * 4. Restores the snapshot into a fresh node directory, boots a second node,
 *    and verifies document count & search hit parity.
 * 5. Dispatches an ops alert (`ops@searchhq.org`) if any check fails.
 */
export async function runBackupRestoreDrill(options: {
  binaryPath: string
  collection?: string
  documents?: Array<Record<string, unknown>>
}): Promise<BackupDrillResult> {
  const started = performance.now()
  const collection = options.collection ?? 'drill_items'
  const docs = options.documents ?? [
    { id: 'd1', title: 'Hopeman Close', city: 'Elgin' },
    { id: 'd2', title: 'Rue de Rivoli', city: 'Paris' },
    { id: 'd3', title: 'Kongens Nytorv', city: 'Copenhagen' },
  ]

  if (!existsSync(options.binaryPath))
    throw new Error(`zig-search binary not found at ${options.binaryPath}`)

  const work = mkdtempSync(join(tmpdir(), 'searchhq-backup-drill-'))
  const primaryDir = join(work, 'primary')
  // The engine takes a name, never a path, and keeps snapshots in its own data directory.
  const snapshotName = 'drill'
  const snapDir = join(primaryDir, '.snapshots', 'default', snapshotName, collection)
  const restoredDir = join(work, 'restored')
  mkdirSync(primaryDir, { recursive: true })
  mkdirSync(join(restoredDir, 'default'), { recursive: true })

  const [port1, port2] = await freePorts()
  const adminKey = 'drill-root-key'
  const url1 = `http://127.0.0.1:${port1}`
  const url2 = `http://127.0.0.1:${port2}`
  const headers = { Authorization: `Bearer ${adminKey}`, 'Content-Type': 'application/json' }

  const proc1 = Bun.spawn([options.binaryPath, 'serve', primaryDir, '--host', '127.0.0.1', '--port', String(port1), '--threads', '1', '--no-sync'], {
    env: { ZIG_SEARCH_ADMIN_KEY: adminKey },
    stdout: 'ignore',
    stderr: 'ignore',
  })
  let proc2: ReturnType<typeof Bun.spawn> | null = null

  try {
    await waitHealthy(url1)

    const createRes = await fetch(`${url1}/v1/collections/${collection}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ fields: ['title', 'city'] }),
    })
    if (!createRes.ok)
      throw new Error(`Create collection failed: ${await createRes.text()}`)

    const putRes = await fetch(`${url1}/v1/collections/${collection}/documents`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminKey}`, 'Content-Type': 'application/x-ndjson' },
      body: `${docs.map(d => JSON.stringify(d)).join('\n')}\n`,
    })
    if (!putRes.ok)
      throw new Error(`Index failed: ${await putRes.text()}`)

    const snapRes = await fetch(`${url1}/v1/collections/${collection}/snapshot`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ path: snapshotName }),
    })
    if (!snapRes.ok)
      throw new Error(`Snapshot failed: ${await snapRes.text()}`)
    const snap = await snapRes.json() as { files: Array<{ name: string, size: number, sha256: string }> }

    const resolvedSnapDir = resolve(snapDir)
    let verifiedChecksums = 0
    for (const file of snap.files) {
      const filePath = resolve(resolvedSnapDir, file.name)
      if (filePath !== resolvedSnapDir && !filePath.startsWith(`${resolvedSnapDir}${sep}`))
        throw new Error(`Snapshot path traversal rejected: ${file.name}`)
      const bytes = readFileSync(filePath)
      const actual = createHash('sha256').update(bytes).digest('hex')
      if (actual !== file.sha256 || bytes.length !== file.size)
        throw new Error(`Snapshot checksum mismatch on ${file.name}`)
      verifiedChecksums++
    }

    // Restore snapshot into fresh node's default namespace
    cpSync(snapDir, join(restoredDir, 'default', collection), { recursive: true })

    proc2 = Bun.spawn([options.binaryPath, 'serve', restoredDir, '--host', '127.0.0.1', '--port', String(port2), '--threads', '1', '--no-sync'], {
      env: { ZIG_SEARCH_ADMIN_KEY: adminKey },
      stdout: 'ignore',
      stderr: 'ignore',
    })
    await waitHealthy(url2)

    const descRes = await fetch(`${url2}/v1/collections/${collection}`, { headers })
    if (!descRes.ok)
      throw new Error(`Restored collection describe failed: ${await descRes.text()}`)
    const desc = await descRes.json() as { documents: number }

    const searchRes = await fetch(`${url2}/v1/collections/${collection}/search`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ q: 'hopeman' }),
    })
    const search = await searchRes.json() as { found: number, hits: Array<{ id?: string, document?: { id?: string } }> }
    const topId = search.hits[0]?.id ?? search.hits[0]?.document?.id
    const searchVerified = search.found >= 1 && topId === 'd1'
    const ok = desc.documents === docs.length && searchVerified

    if (!ok) {
      await sendOpsAlert({
        severity: 'critical',
        category: 'backup',
        subject: `Backup restore drill failed for ${collection}`,
        message: `Expected ${docs.length} docs and Hopeman hit, got ${desc.documents} docs (searchVerified=${searchVerified}).`,
      })
    }

    return {
      ok,
      collection,
      indexedDocuments: docs.length,
      restoredDocuments: desc.documents,
      snapshotFiles: snap.files.length,
      verifiedChecksums,
      searchVerified,
      durationMs: Number((performance.now() - started).toFixed(2)),
    }
  }
  catch (err) {
    await sendOpsAlert({
      severity: 'critical',
      category: 'backup',
      subject: `Backup restore drill error for ${collection}`,
      message: err instanceof Error ? err.message : String(err),
    })
    throw err
  }
  finally {
    for (const p of [proc1, proc2]) {
      if (!p)
        continue
      try {
        p.kill('SIGKILL')
      }
      catch {}
      await p.exited.catch(() => {})
    }
    rmSync(work, { recursive: true, force: true })
  }
}
