import type { OpenApiSpec } from '@stacksjs/api'
import { Action } from '@stacksjs/actions/runtime'
import { generateOpenApi } from '@stacksjs/api'
import { describeControl } from '../../resources/data/controlApi'
import { engineOpenApiPaths } from '../../resources/data/engineApi'
import { POOL_URL } from '../../resources/functions/searchCurl'
import { siteUrl } from '../Support/siteUrl'

/**
 * The routes of routes/api.ts that are nobody's API: the handshakes of our own
 * clients. The framework registers hundreds more, so what is described is
 * named here rather than what is not.
 */
const DESCRIBED = /^\/api\/(?:projects|management-keys|clusters|billing|team|audit-log|status|demo|health|openapi\.json)(?:\/|$)/
/** What a management key reaches besides a session (app/Support/managementKeys.ts). */
const KEYED = /^\/api\/projects(?:\/|$)/
const PUBLIC = /^\/api\/(?:status|demo|health|openapi\.json)(?:\/|$)/

async function describe(): Promise<Record<string, unknown>> {
  const generated: OpenApiSpec = await generateOpenApi({ write: false })
  const paths: Record<string, unknown> = engineOpenApiPaths()
  for (const [path, item] of Object.entries(generated.paths)) {
    if (!DESCRIBED.test(path))
      continue
    // The list routes are registered as `/api/projects/`; clients call them without the slash.
    const called = path.replace(/\/$/, '')
    paths[called] = Object.fromEntries(Object.entries(item).map(([method, operation]) => [method, {
      ...operation,
      ...describeControl(method, called, PUBLIC.test(path)),
      servers: [{ url: siteUrl() }],
      security: PUBLIC.test(path) ? [] : KEYED.test(path) ? [{ Session: [] }, { ManagementKey: [] }] : [{ Session: [] }],
    }]))
  }
  return {
    openapi: '3.1.0',
    info: {
      title: 'SearchHQ API',
      version: '1.0.0',
      description: 'The engine\'s endpoints take a project API key. The `/api` endpoints are the dashboard\'s own: they take a signed-in session, and a write needs its CSRF token. Those under `/api/projects` also take a management key, and then no CSRF token.',
      license: { name: 'MIT', url: 'https://github.com/zig-utils/zig-search/blob/main/LICENSE' },
    },
    servers: [{ url: POOL_URL, description: 'The shared pool' }],
    components: {
      schemas: generated.components.schemas,
      securitySchemes: {
        ProjectKey: { type: 'http', scheme: 'bearer', description: 'A project key: searchhq_pk_… to search, searchhq_sk_… to write' },
        ProjectKeyHeader: { type: 'apiKey', in: 'header', name: 'X-API-Key' },
        TypesenseKey: { type: 'apiKey', in: 'header', name: 'X-TYPESENSE-API-KEY' },
        ManagementKey: { type: 'http', scheme: 'bearer', description: 'A key made under Settings, for CI and Terraform' },
        Session: { type: 'apiKey', in: 'cookie', name: 'auth-token', description: 'The session cookie signing in sets' },
      },
    },
    paths,
  }
}

let document: Promise<string> | undefined

export default new Action({
  name: 'OpenApiAction',
  description: 'The OpenAPI 3.1 description of the engine and control plane APIs',
  method: 'GET',

  async handle() {
    // Routes do not change while the process runs, so it is built once; a
    // failure is not kept.
    document ??= describe().then(spec => JSON.stringify(spec, null, 2)).catch((error) => {
      document = undefined
      throw error
    })
    return new Response(await document, {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
        'Cross-Origin-Resource-Policy': 'cross-origin',
        'Cache-Control': 'public, max-age=3600',
      },
    })
  },
})
