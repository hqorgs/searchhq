/**
 * The request console on the home page (resources/components/HeroSearchPreview.stx).
 * Each answer is the engine's own, cut to the fields that fit.
 */
export const heroSamples = {
  native: {
    method: 'POST',
    path: '/v1/collections/streets/search',
    request: `{\n  "q": "hopeman c",\n  "filter": "country = GB",\n  "facets": "city",\n  "timeout_ms": 25\n}`,
    response: `{\n  "found": 2, "partial": false,\n  "hits": [\n    { "document": { "id": "1", "name": "Hopeman Close" } },\n    { "document": { "id": "2", "name": "Hopeman Crescent" } }\n  ],\n  "facets": [{ "column": "city", "values": [{ "value": "Elgin", "count": 2 }] }]\n}`,
  },
  typesense: {
    method: 'GET',
    path: '/collections/streets/documents/search?q=hopeman%20c&query_by=name,city',
    request: `// Your Typesense client, with a new host and key\nnew Typesense.Client({\n  nodes: [{ host: 'pool.searchhq.org', port: 443, protocol: 'https' }],\n  apiKey: process.env.SEARCHHQ_SEARCH_KEY\n})`,
    response: `{\n  "found": 2,\n  "hits": [{\n    "document": { "id": "1", "name": "Hopeman Close" },\n    "highlight": { "name": { "snippet": "<mark>Hopeman</mark> <mark>C</mark>lose" } }\n  }]\n}`,
  },
  meilisearch: {
    method: 'POST',
    path: '/indexes/articles/search',
    request: `// Your Meilisearch client, with a new host and key\nnew Meilisearch({\n  host: 'https://pool.searchhq.org',\n  apiKey: process.env.SEARCHHQ_SEARCH_KEY\n}).index('articles').search('running shoes', { attributesToHighlight: ['title'] })`,
    response: `{\n  "estimatedTotalHits": 1,\n  "hits": [{\n    "id": 1,\n    "title": "Trail running shoe",\n    "_formatted": { "title": "Trail <em>running</em> shoe" }\n  }]\n}`,
  },
  raft: {
    method: 'GET',
    path: '/v1/raft/status',
    request: `# One of three nodes on a private network\nZIG_SEARCH_ADMIN_KEY=your-root-key zig-search serve /mnt/zig-search-data \\\n  --raft-node-id 1 \\\n  --raft-peers 1=http://10.42.0.10:8108,2=http://10.42.0.11:8108,3=http://10.42.0.12:8108`,
    response: `{\n  "enabled": true, "node_id": 1, "role": "leader",\n  "term": 4, "commit_index": 1280,\n  "quorum_size": 2, "peer_count": 3\n}`,
  },
} as const
