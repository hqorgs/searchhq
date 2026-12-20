import type { RouteDefinition, RouteRegistry } from '@stacksjs/router'

export type { RouteDefinition, RouteRegistry }

/**
 * Application route registry.
 *
 * `api` mounts `routes/api.ts` under `/api`.
 * `web` mounts `routes/web.ts` at `/` (no prefix) for CORS-enabled hosted
 * Web Component CDN assets (`/searchhq-elements.js`, `/elements/*`).
 * `hq` mounts `routes/hq.ts` at `/` (no prefix): the HQ connect, usage and
 * index-sync endpoints, whose paths every HQ client calls exactly.
 */
export default {
  api: 'api',
  web: 'web',
  hq: { path: 'hq', prefix: '' },
} satisfies RouteRegistry
