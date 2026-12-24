import type { EngineNode } from '../fixtures/engine'
import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { featureTest } from '@stacksjs/testing'
import { engineActions, KEY_ACTIONS } from '../../app/Support/apiKeys'
import { engineOperations } from '../../resources/data/engineApi'
import { ENGINE_BIN, startEngine } from '../fixtures/engine'

/** /api/openapi.json, held to the routes there are and to what a real engine answers. */
interface Operation { operationId: string, security: unknown[], responses: Record<string, unknown> }

// Handshakes of our own pages and clients, left out on purpose.
const NOT_DESCRIBED = ['/site-search', '/desktop/overview', '/csrf-token', '/csp-report']

describe('the API description', () => {
  let paths: Record<string, Record<string, Operation>>
  let text: string

  beforeAll(async () => {
    const res = await featureTest().get('/api/openapi.json')
    expect(res.status).toBe(200)
    text = await res.text()
    paths = JSON.parse(text).paths
  }, 60_000)

  it('has every route of routes/api.ts', () => {
    let prefix = ''
    const missing: string[] = []
    for (const line of readFileSync(resolve('routes/api.ts'), 'utf8').split('\n')) {
      const group = /^route\.group\(\{ prefix: '([^']+)'/.exec(line)
      if (group)
        prefix = group[1]!
      else if (line.startsWith('})'))
        prefix = ''
      const found = /^\s*route\.(get|post|put|patch|delete)\('([^']+)'/.exec(line)
      if (!found)
        continue
      const path = `${line.startsWith(' ') ? prefix : ''}${found[2]}`.replace(/\/$/, '')
      if (!NOT_DESCRIBED.includes(path) && !paths[`/api${path}`]?.[found[1]!])
        missing.push(`${found[1]} ${path}`)
    }
    expect(missing).toEqual([])
  })

  it('describes nothing of the framework, with unique ids and who may call each', () => {
    expect(Object.keys(paths).filter(path => path.startsWith('/api/dashboard') || path.startsWith('/_'))).toEqual([])
    const operations = Object.values(paths).flatMap(item => Object.values(item))
    expect(new Set(operations.map(operation => operation.operationId)).size).toBe(operations.length)
    for (const operation of operations)
      expect(Array.isArray(operation.security), operation.operationId).toBe(true)
    expect(paths['/api/health']!.get!.security).toEqual([])
    expect(paths['/api/projects']!.post!.security).toEqual([{ Session: [] }])
    // Every schema it points at is in the document.
    const { schemas } = JSON.parse(text).components
    for (const [, name] of text.matchAll(/"#\/components\/schemas\/([^"]+)"/g))
      expect(schemas[name!], name).toBeDefined()
  })

  describe.skipIf(!ENGINE_BIN)('on a real engine', () => {
    let node: EngineNode
    beforeAll(async () => {
      node = await startEngine()
    }, 30_000)
    afterAll(() => node?.stop())

    it('answers every engine operation as described', async () => {
      const wrong: string[] = []
      const valueOf = (action: string) => `only-${action.replace(':', '-')}-key`
      for (const action of KEY_ACTIONS) {
        const actions = engineActions([action])
        if (actions.length)
          await fetch(`${node.url}/keys`, { method: 'POST', headers: { 'Authorization': `Bearer ${node.adminKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ value: valueOf(action), actions, collections: ['*'] }) })
      }
      for (const { method, path, action, example, contentType, success = 200 } of engineOperations) {
        const url = new URL(path.replace(/\{(\w+)\}/g, (_, name) => encodeURIComponent(example.params![name]!)), node.url)
        for (const [name, value] of Object.entries(example.query ?? {}))
          url.searchParams.set(name, String(value))
        const send = (headers: Record<string, string>) => fetch(url, {
          method: method.toUpperCase(),
          headers: { ...headers, ...(example.body === undefined ? {} : { 'Content-Type': contentType ?? 'application/json' }) },
          body: example.body === undefined ? undefined : typeof example.body === 'string' ? example.body : JSON.stringify(example.body),
        })
        if (action && (await send({})).status !== 401)
          wrong.push(`${method} ${path} works without a key`)
        const other = action === 'curation:write' ? 'synonyms:write' : 'curation:write'
        if (action && (await send({ Authorization: `Bearer ${valueOf(other)}` })).status < 400)
          wrong.push(`${method} ${path} works without ${action}`)
        const res = await send(action ? { Authorization: `Bearer ${valueOf(action)}` } : {})
        const answer = await res.text()
        if (res.status !== success)
          wrong.push(`${method} ${path} answered ${res.status}, not ${success}: ${answer.slice(0, 200)}`)
        else if (path.endsWith('/search') && !/"(?:found|estimatedTotalHits)":[1-9]/.test(answer))
          wrong.push(`${method} ${path} found nothing: ${answer.slice(0, 200)}`)
      }
      expect(wrong).toEqual([])
    }, 30_000)
  })
})
