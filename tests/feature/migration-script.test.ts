import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { migrationScript } from '../../resources/functions/migrationScript'
import { ENGINE_BIN, startEngine } from '../fixtures/engine'

/** The scripts /migrate/{engine} hands out, run for real between two engines that speak both APIs. */
describe.skipIf(!ENGINE_BIN)('migration scripts', () => {
  type Node = Awaited<ReturnType<typeof startEngine>>
  let source: Node
  let target: Node
  const folder = mkdtempSync(join(tmpdir(), 'searchhq-migrate-'))

  beforeAll(async () => {
    [source, target] = await Promise.all([startEngine(), startEngine()])
  }, 60_000)

  afterAll(async () => {
    await Promise.all([source?.stop(), target?.stop()])
    rmSync(folder, { recursive: true, force: true })
  })

  async function send(node: Node, path: string, init: RequestInit = {}): Promise<string> {
    const response = await fetch(`${node.url}${path}`, { ...init, headers: { 'Authorization': `Bearer ${node.adminKey}`, 'X-TYPESENSE-API-KEY': node.adminKey, 'Content-Type': 'application/json', ...init.headers } })
    const text = await response.text()
    expect(response.ok, `${path}: ${text}`).toBe(true)
    return text
  }

  const call = async (node: Node, path: string, init?: RequestInit) => JSON.parse(await send(node, path, init))

  async function run(from: 'typesense' | 'meilisearch', name: string): Promise<{ code: number, output: string }> {
    const script = migrationScript({ from, source: source.url, target: target.url, name })
    const child = Bun.spawn(['sh', '-c', script], {
      cwd: folder,
      env: { PATH: process.env.PATH, TYPESENSE_API_KEY: source.adminKey, MEILI_API_KEY: source.adminKey, SEARCHHQ_ADMIN_KEY: target.adminKey },
      stdout: 'pipe',
      stderr: 'pipe',
    })
    const [out, err, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited])
    return { code, output: `${out}${err}`.trim() }
  }

  it('moves a Typesense collection, and can be run twice', async () => {
    await call(source, '/collections', { method: 'POST', body: JSON.stringify({ name: 'shoes', fields: [{ name: 'title', type: 'string' }, { name: 'price', type: 'int32' }] }) })
    const rows = Array.from({ length: 1200 }, (_, at) => JSON.stringify({ id: String(at), title: `Shoe ${at}`, price: at }))
    await send(source, '/collections/shoes/documents/import?action=create', { method: 'POST', body: rows.join('\n') })
    for (let turn = 0; turn < 2; turn++)
      expect(await run('typesense', 'shoes')).toEqual({ code: 0, output: 'Imported 1200 documents.' })
    expect((await call(target, '/collections/shoes')).num_documents).toBe(1200)
  }, 60_000)

  it('moves every page of a Meilisearch index with its settings', async () => {
    await call(source, '/indexes', { method: 'POST', body: JSON.stringify({ uid: 'books', primaryKey: 'id' }) })
    await call(source, '/indexes/books/settings', { method: 'PATCH', body: JSON.stringify({ filterableAttributes: ['year'] }) })
    await call(source, '/indexes/books/documents', { method: 'POST', body: JSON.stringify(Array.from({ length: 2300 }, (_, at) => ({ id: at, title: `Book ${at}`, year: 1900 + at % 100 }))) })
    expect(await run('meilisearch', 'books')).toEqual({ code: 0, output: 'Copied 2300 documents.' })
    expect((await call(target, '/indexes/books/documents?limit=1')).total).toBe(2300)
    expect((await call(target, '/indexes/books/search', { method: 'POST', body: JSON.stringify({ q: '', filter: 'year = 1950' }) })).hits.length).toBeGreaterThan(0)
  }, 60_000)

  it('stops with an error when the source has no such collection', async () => {
    for (const from of ['typesense', 'meilisearch'] as const)
      expect((await run(from, 'nothing-here')).code).not.toBe(0)
  }, 30_000)
})
