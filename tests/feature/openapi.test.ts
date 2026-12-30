import type { EngineNode } from '../fixtures/engine'
import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { featureTest } from '@stacksjs/testing'
import { engineActions, KEY_ACTIONS } from '../../app/Support/apiKeys'
import { controlOperations } from '../../resources/data/controlApi'
import { engineOperations } from '../../resources/data/engineApi'
import { ENGINE_BIN, startEngine } from '../fixtures/engine'

/** /api/openapi.json, held to the routes there are and to what a real engine answers. */
interface Operation {
  operationId: string
  security: unknown[]
  responses: Record<string, unknown>
  parameters?: Array<{ name: string, in: string }>
  requestBody?: { content: Record<string, { schema: { properties?: Record<string, unknown> } }> }
}

// Handshakes of our own pages and clients, and Stripe's, left out on purpose.
const NOT_DESCRIBED = ['/widget-searches', '/webhooks/stripe', '/site-search', '/desktop/overview', '/csrf-token', '/csp-report', '/theme']

describe('the API description', () => {
  let paths: Record<string, Record<string, Operation>>
  let text: string

  beforeAll(async () => {
    const res = await featureTest().get('/api/openapi.json')
    expect(res.status).toBe(200)
    text = await res.text()
    paths = JSON.parse(text).paths
  }, 60_000)

  /** Every route of routes/api.ts that is described: its method, path, action and the rest of its line. */
  function routes(): Array<{ method: string, path: string, action: string, line: string }> {
    let prefix = ''
    const found: Array<{ method: string, path: string, action: string, line: string }> = []
    for (const line of readFileSync(resolve('routes/api.ts'), 'utf8').split('\n')) {
      const group = /^route\.group\(\{ prefix: '([^']+)'/.exec(line)
      if (group)
        prefix = group[1]!
      else if (line.startsWith('})'))
        prefix = ''
      const route = /^\s*route\.(get|post|put|patch|delete)\('([^']+)', '([^']+)'/.exec(line)
      if (!route)
        continue
      const path = `${line.startsWith(' ') ? prefix : ''}${route[2]}`.replace(/\/$/, '')
      if (!NOT_DESCRIBED.includes(path))
        found.push({ method: route[1]!, path: `/api${path}`, action: route[3]!, line })
    }
    return found
  }

  it('has every route of routes/api.ts, in words of its own', () => {
    const missing = routes().filter(({ method, path }) => !paths[path]?.[method] || !controlOperations[`${method} ${path}`])
    expect(missing).toEqual([])
    const known = new Set(routes().map(({ method, path }) => `${method} ${path}`))
    expect(Object.keys(controlOperations).filter(name => !known.has(name))).toEqual([])
  })

  // What an action takes and answers is read from its source, so a new field
  // or refusal that is not described fails here.
  it('describes each field, answer and refusal of every action', () => {
    const wrong: string[] = []
    for (const { method, path, action, line } of routes()) {
      const operation = paths[path]![method]!
      const name = `${method} ${path}`
      const source = readFileSync(resolve(`app/${action}.ts`), 'utf8')
      const described = [
        ...(operation.parameters ?? []).filter(parameter => parameter.in === 'query').map(parameter => parameter.name),
        ...Object.keys(operation.requestBody?.content['application/json']?.schema.properties ?? {}),
      ]
      const taken = new Set([...source.matchAll(/(?:request\.(?:get|has|input)|\b(?:has|given|changed))\('(\w+)'/g)].map(match => match[1]!))
      for (const field of taken) {
        if (!described.includes(field))
          wrong.push(`${name} takes ${field}`)
      }
      const success = /(?:, |status: )(20[12])\b/.exec(source)?.[1] ?? '200'
      if (!operation.responses[success] || (success !== '200' && operation.responses['200']))
        wrong.push(`${name} answers ${success}`)
      if (Boolean(operation.responses['429']) !== line.includes('.rateLimit('))
        wrong.push(`${name} and its limit`)
      const refusals = [...source.matchAll(/HttpError\((\d{3})/g)].map(match => match[1]!)
      if (line.includes('plan:'))
        refusals.push('402')
      if (path.includes('{'))
        refusals.push('404')
      for (const status of new Set(refusals)) {
        if (!operation.responses[status])
          wrong.push(`${name} refuses with ${status}`)
      }
    }
    expect(wrong).toEqual([])
  })

  it('describes nothing of the framework, with unique ids and who may call each', () => {
    expect(Object.keys(paths).filter(path => path.startsWith('/api/dashboard') || path.startsWith('/_'))).toEqual([])
    const operations = Object.values(paths).flatMap(item => Object.values(item))
    expect(new Set(operations.map(operation => operation.operationId)).size).toBe(operations.length)
    for (const operation of operations)
      expect(Array.isArray(operation.security), operation.operationId).toBe(true)
    expect(paths['/api/health']!.get!.security).toEqual([])
    expect(paths['/api/projects']!.post!.security).toEqual([{ Session: [] }, { ManagementKey: [] }])
    expect(paths['/api/billing']!.get!.security).toEqual([{ Session: [] }])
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
