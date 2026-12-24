/**
 * The tabs of the home page's quickstart (resources/components/HomeQuickstart.stx).
 *
 * A snippet may open with an `import` line but not have one further down: this
 * module is bundled for the browser, and stx takes a line that starts with
 * `import` for one of its own, inside a string too.
 */
export const quickSnippets = {
  local: {
    label: 'Local server · macOS & Linux',
    code: `# Build the open-source server and start it\ngit clone https://github.com/zig-utils/zig-search && cd zig-search\npantry install && zig build -Doptimize=fast\n\nZIG_SEARCH_ADMIN_KEY=local-root-key ./zig-out/bin/zig-search serve ./data --port 8108`,
  },
  embedded: {
    label: 'Bun FFI · Zero-Server Embedded Mode',
    code: `import { useZigSearch } from '@stacksjs/search-engine'\n\n// .env: ZIG_SEARCH_MODE=embedded, ZIG_SEARCH_DATA_DIR=./storage/search\nconst search = await useZigSearch()\nawait search.addDocuments('articles', [{ id: '1', title: 'Running search in Bun' }])\nconst { hits } = await search.search('articles', { q: 'run' })`,
  },
  raft: {
    label: 'Multi-Writer Raft · 3-Node Quorum',
    code: `# Node 1 of 3 over private VPC (ts-cloud automates all 3 AZs + /v1/raft/* isolation)\nzig-search serve /mnt/zig-search-data --host 0.0.0.0 --port 8108 \\\n  --raft-node-id 1 \\\n  --raft-peers 1=http://10.42.0.10:8108,2=http://10.42.0.11:8108,3=http://10.42.0.12:8108`,
  },
  ci: {
    label: 'GitHub Actions',
    code: `# Build a pinned zig-search and run it beside your tests\n- uses: mlugg/setup-zig@v2\n  with:\n    version: 0.17.1\n- run: |\n    git clone https://github.com/zig-utils/zig-search ../zig-search\n    cd ../zig-search && git checkout $ZIG_SEARCH_REF && zig build -Doptimize=fast\n- run: ../zig-search/zig-out/bin/zig-search serve /tmp/search --port 8108 &\n  env:\n    ZIG_SEARCH_ADMIN_KEY: ci-root-key`,
  },
} as const
