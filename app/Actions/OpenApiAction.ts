import { Action } from '@stacksjs/actions/runtime'

const OPENAPI_SPEC = {
  openapi: '3.1.0',
  info: {
    title: 'SearchHQ & zig-search API',
    version: '1.0.0',
    summary: 'On-disk full-text, stemmed, vector and hybrid search with Native v1, Typesense and Meilisearch wire protocols.',
    license: { name: 'MIT', url: 'https://github.com/zig-utils/zig-search/blob/main/LICENSE' },
  },
  servers: [
    { url: 'https://pool.searchhq.org', description: 'SearchHQ Managed Multi-Tenant Pool' },
    { url: 'https://searchhq.org', description: 'SearchHQ Control Plane, Demo & Hosted Elements CDN' },
  ],
  components: {
    securitySchemes: {
      SearchHQApiKey: { type: 'apiKey', in: 'header', name: 'x-searchhq-api-key' },
      TypesenseApiKey: { type: 'apiKey', in: 'header', name: 'X-TYPESENSE-API-KEY' },
      MeilisearchBearer: { type: 'http', scheme: 'bearer', bearerFormat: 'API Key or HS256 Tenant JWT' },
    },
  },
  paths: {
    '/v1/collections/{collection}/search': {
      post: {
        tags: ['Native v1'],
        summary: 'Full-text, stemmed, filtered, vector or hybrid RRF search',
        security: [{ SearchHQApiKey: [] }],
        parameters: [{ name: 'collection', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  q: { type: 'string', example: 'hopeman c' },
                  filter: { type: 'string', example: 'country = GB' },
                  stem: { type: 'string', enum: ['none', 'en', 'fr', 'de', 'es', 'pt', 'it', 'nl'] },
                  typos: { type: 'integer', minimum: 0, maximum: 2, default: 1 },
                  limit: { type: 'integer', default: 10 },
                  timeout_ms: { type: 'integer', description: 'Soft deadline returning best partial results if exceeded' },
                  hybrid: {
                    type: 'object',
                    properties: {
                      field: { type: 'string' },
                      vector: { type: 'array', items: { type: 'number' } },
                      k: { type: 'integer', default: 10 },
                    },
                  },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Search hits with latency, facets and partial flag' },
        },
      },
    },
    '/v1/raft/status': {
      get: {
        tags: ['Raft Consensus (Private VPC)'],
        summary: 'Inspect Raft term, leader role, commit index and quorum state',
        security: [{ SearchHQApiKey: [] }],
        responses: { 200: { description: 'Current node Raft consensus status' } },
      },
    },
    '/v1/snapshots': {
      post: {
        tags: ['Native v1'],
        summary: 'Create an instant copy-on-write hard-link snapshot',
        security: [{ SearchHQApiKey: [] }],
        responses: { 200: { description: 'Snapshot manifest and file checksums' } },
      },
    },
    '/collections/{collection}/documents/search': {
      get: {
        tags: ['Typesense-Compatible'],
        summary: 'Drop-in Typesense document search with stemming, facets, synonyms and curation',
        security: [{ TypesenseApiKey: [] }],
        parameters: [
          { name: 'collection', in: 'path', required: true, schema: { type: 'string' } },
          { name: 'q', in: 'query', required: true, schema: { type: 'string' } },
          { name: 'query_by', in: 'query', required: true, schema: { type: 'string' } },
          { name: 'num_typos', in: 'query', schema: { type: 'integer', default: 2 } },
          { name: 'filter_by', in: 'query', schema: { type: 'string' } },
        ],
        responses: { 200: { description: 'Typesense-formatted search response' } },
      },
    },
    '/indexes/{uid}/search': {
      post: {
        tags: ['Meilisearch-Compatible'],
        summary: 'Drop-in Meilisearch search with localizedAttributes stemming, _formatted highlights and facets',
        security: [{ MeilisearchBearer: [] }],
        parameters: [{ name: 'uid', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  q: { type: 'string' },
                  limit: { type: 'integer', default: 20 },
                  filter: { type: 'string' },
                  attributesToHighlight: { type: 'array', items: { type: 'string' } },
                },
              },
            },
          },
        },
        responses: { 200: { description: 'Meilisearch-formatted search response' } },
      },
    },
    '/api/demo/search': {
      get: {
        tags: ['Public Demo'],
        summary: 'Public instant-search demo endpoint showcasing FST prefix, Porter2 stemming and typo tolerance',
        parameters: [
          { name: 'q', in: 'query', schema: { type: 'string' } },
          { name: 'stem', in: 'query', schema: { type: 'string', default: 'en' } },
          { name: 'typos', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'category', in: 'query', schema: { type: 'string' } },
        ],
        responses: { 200: { description: 'Demo search hits and category facets' } },
      },
    },
    '/api/health': {
      get: {
        tags: ['Operations'],
        summary: 'Public operational health and engine capability summary',
        responses: { 200: { description: 'Operational health JSON' } },
      },
    },
    '/elements/manifest.json': {
      get: {
        tags: ['Web Components CDN'],
        summary: 'Hosted @searchhq/elements revision manifest with SHA-384 SRI and CSP style hashes',
        responses: { 200: { description: 'Immutable hosted elements manifest' } },
      },
    },
  },
}

export default new Action({
  name: 'OpenApiAction',
  description: 'Serve SearchHQ & zig-search OpenAPI 3.1.0 specification with CORS',
  method: 'GET',

  handle() {
    return new Response(JSON.stringify(OPENAPI_SPEC, null, 2), {
      status: 200,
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
