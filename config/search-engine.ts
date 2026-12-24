import type { SearchEngineConfig } from '@stacksjs/types'

/**
 * The framework's model search, which SearchHQ does not use. It is off:
 * without this file the framework sends every new user's and team's name and
 * email address to a Meilisearch it expects on 127.0.0.1:7700, and production
 * shares its host with other apps.
 *
 * What customers search is the zig-search pool, set in config/searchhq.ts.
 */
export default {
  driver: 'null',
} satisfies SearchEngineConfig
