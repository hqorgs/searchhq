/** The engine commit the samples build, and the Zig it needs: the ones CI tests SearchHQ with (.github/workflows/ci.yml). */
export const ENGINE_COMMIT = 'c444cdfca74a45c7d07630c082775a8d5c9082f8'
export const ENGINE_ZIG = '0.17.1'

/**
 * The tabs of the home page's quickstart (resources/components/HomeQuickstart.stx).
 *
 * A snippet may open with an `import` line but not have one further down: this
 * module is bundled for the browser, and stx takes a line that starts with
 * `import` for one of its own, inside a string too.
 */
export const quickSnippets = {
  hosted: {
    label: 'Our shared pool · free',
    code: `# With an admin key from your dashboard: make a collection, add a document, search it\ncurl https://pool.searchhq.org/v1/collections/products -X PUT \\\n  -H "Authorization: Bearer $SEARCHHQ_ADMIN_KEY" -d '{"fields":["title"],"text":{"stem":"en"}}'\n\ncurl https://pool.searchhq.org/v1/collections/products/documents \\\n  -H "Authorization: Bearer $SEARCHHQ_ADMIN_KEY" -H "Content-Type: application/x-ndjson" \\\n  -d '{"id":"1","title":"Trail running shoes"}'\n\ncurl "https://pool.searchhq.org/v1/collections/products/search?q=runing" \\\n  -H "Authorization: Bearer $SEARCHHQ_ADMIN_KEY"`,
  },
  local: {
    label: 'Local server · macOS & Linux',
    code: `# Build the open-source server and start it\ngit clone https://github.com/zig-utils/zig-search && cd zig-search\npantry install && zig build -Doptimize=fast\n\nZIG_SEARCH_ADMIN_KEY=local-root-key ./zig-out/bin/zig-search serve ./data --port 8108`,
  },
  embedded: {
    label: 'Bun FFI · Zero-Server Embedded Mode',
    code: `import { useZigSearch } from '@stacksjs/search-engine'\n\n// .env: ZIG_SEARCH_MODE=embedded, ZIG_SEARCH_DATA_DIR=./storage/search\nconst search = await useZigSearch()\nawait search.addDocuments('articles', [{ id: '1', title: 'Running search in Bun' }])\nconst { hits } = await search.search('articles', { q: 'run' })`,
  },
  raft: {
    label: 'Raft Cluster · Experimental',
    code: `# Node 1 of 3, on a private network. The other two use --raft-node-id 2 and 3\n# and the same admin key. Each needs its own disk\nZIG_SEARCH_ADMIN_KEY=your-root-key zig-search serve /mnt/zig-search-data --host 0.0.0.0 --port 8108 \\\n  --raft-node-id 1 \\\n  --raft-peers 1=http://10.42.0.10:8108,2=http://10.42.0.11:8108,3=http://10.42.0.12:8108`,
  },
  ci: {
    label: 'GitHub Actions',
    code: `# Build a pinned zig-search and run it beside your tests\n- uses: mlugg/setup-zig@v2\n  with:\n    version: ${ENGINE_ZIG}\n- run: |\n    git clone https://github.com/zig-utils/zig-search ../zig-search\n    cd ../zig-search && git checkout ${ENGINE_COMMIT} && zig build -Doptimize=fast\n- run: |\n    ../zig-search/zig-out/bin/zig-search serve /tmp/search --port 8108 &\n    curl -fs --retry 50 --retry-delay 1 --retry-connrefused http://127.0.0.1:8108/health\n  env:\n    ZIG_SEARCH_ADMIN_KEY: ci-root-key`,
  },
} as const
