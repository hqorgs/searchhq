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
      SearchHQApiKey: { type: 'http', scheme: 'bearer', bearerFormat: 'searchhq_pk_ or searchhq_sk_ key' },
      SearchHQApiKeyHeader: { type: 'apiKey', in: 'header', name: 'X-API-Key' },
      TypesenseApiKey: { type: 'apiKey', in: 'header', name: 'X-TYPESENSE-API-KEY' },
      MeilisearchBearer: { type: 'http', scheme: 'bearer', bearerFormat: 'API Key or HS256 Tenant JWT' },
    },
  },
  paths: {
    '/v1/collections/{collection}/search': {
      post: {
        tags: ['Native v1'],
        summary: 'Full-text, stemmed, filtered, vector or hybrid RRF search',
        security: [{ SearchHQApiKey: [] }, { SearchHQApiKeyHeader: [] }],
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
                  sort: { type: 'string', description: 'Columns, comma separated; a leading - sorts descending', example: '-price' },
                  facets: { type: 'string', description: 'Columns, comma separated', example: 'category,brand' },
                  typos: { type: 'integer', minimum: 0, maximum: 2, default: 2 },
                  offset: { type: 'integer', default: 0 },
                  limit: { type: 'integer', default: 10 },
                  timeout_ms: { type: 'integer', description: 'Soft deadline returning best partial results if exceeded' },
                  vector: {
                    type: 'object',
                    description: 'With q this is a hybrid search; with an empty q the vector ranks alone',
                    required: ['field', 'values'],
                    properties: {
                      field: { type: 'string' },
                      values: { type: 'array', items: { type: 'number' } },
                      k: { type: 'integer', description: 'Neighbours to consider; the limit by default' },
                    },
                  },
                  hybrid: {
                    type: 'object',
                    description: 'How the two rankings are fused',
                    properties: {
                      alpha: { type: 'number', default: 0.5 },
                      rrf_k: { type: 'number', default: 60 },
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
        security: [{ SearchHQApiKey: [] }, { SearchHQApiKeyHeader: [] }],
        responses: { 200: { description: 'Current node Raft consensus status' } },
      },
    },
    '/v1/collections/{collection}/snapshot': {
      post: {
        tags: ['Native v1'],
        summary: 'Create an instant hard-link snapshot (root key of a node you run)',
        security: [{ SearchHQApiKey: [] }, { SearchHQApiKeyHeader: [] }],
        parameters: [{ name: 'collection', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { type: 'object', required: ['path'], properties: { path: { type: 'string', description: 'A name for the snapshot, not a path', example: 'nightly' } } } } },
        },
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
