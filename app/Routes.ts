import type { RouteDefinition, RouteRegistry } from '@stacksjs/router'

export type { RouteDefinition, RouteRegistry }

/**
 * Application route registry.
 *
 * `api` mounts `routes/api.ts` under `/api`.
 * `web` mounts `routes/web.ts` at `/` (no prefix) for CORS-enabled hosted
 * Web Component CDN assets (`/searchhq-elements.js`, `/elements/*`).
 */
export default {
  api: 'api',
  web: 'web',
} satisfies RouteRegistry
