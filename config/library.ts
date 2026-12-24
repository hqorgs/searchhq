import type { LibraryConfig } from '@stacksjs/types/library'

/**
 * **Library Configuration**
 *
 * Defines the publishable SearchHQ Web Component (`@searchhq/elements`) and
 * STX component (`@searchhq/components`) packages built directly from
 * `resources/components/elements/*.stx` via `buddy build:libs`,
 * `buddy build:web-components`, and `buddy libs:publish`.
 *
 * The `hosted` block on `@searchhq/elements` emits immutable hashed browser
 * revisions under `public/elements/` plus the stable public entrypoint
 * `public/searchhq-elements.js` and `public/elements/manifest.json` (with
 * SHA-384 SRI and CSP style hashes). Commit each new revision with
 * `git add -f public/elements/<revision>`; tests/feature/web-component.test.ts
 * checks.
 */
export default {
  name: 'searchhq',
  owner: 'searchhq',
  repository: 'hqorgs/searchhq',
  license: 'MIT',
  author: 'Chris Breuer',
  contributors: ['Chris Breuer'],
  defaultLanguage: 'en',
  releaseable: true,

  packages: [
    {
      name: '@searchhq/elements',
      kind: 'web-components',
      version: '0.1.0',
      access: 'public',
      registry: 'npm',
      prefix: 'searchhq',
      readme: 'resources/components/elements/README.md',
      description: 'Framework-agnostic SearchHQ Web Components (<searchhq-search> and <searchhq-search-box>) for zig-search, Typesense and Meilisearch.',
      keywords: [
        'searchhq',
        'zig-search',
        'search',
        'command-palette',
        'web-components',
        'custom-elements',
        'typesense',
        'meilisearch',
      ],
      include: ['elements/*.stx'],
      hosted: {
        outputDir: 'public/elements',
        base: '/elements',
        entry: 'public/searchhq-elements.js',
      },
    },

    {
      name: '@searchhq/components',
      kind: 'components',
      version: '0.1.0',
      access: 'public',
      registry: 'npm',
      prefix: 'searchhq',
      readme: 'resources/components/elements/README.md',
      description: 'Tree-shakeable SearchHQ STX search components (<searchhq-search> and <searchhq-search-box>).',
      keywords: [
        'searchhq',
        'zig-search',
        'stx',
        'stacks',
        'components',
        'search',
      ],
      include: ['elements/*.stx'],
    },
  ],
} satisfies LibraryConfig
