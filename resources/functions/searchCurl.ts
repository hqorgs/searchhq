/** Where the shared pool answers searches. */
export const POOL_URL = 'https://pool.searchhq.org'

export type SearchApi = 'native' | 'typesense' | 'meilisearch'

/** A value as one shell word. */
export function shellQuote(value: string): string {
  return `'${value.replaceAll('\'', '\'\\\'\'')}'`
}

export interface CurlSearch {
  api: SearchApi
  collection: string
  /** The query string for Typesense's API, the JSON body for the other two. */
  request: Record<string, unknown>
}

/** What runs a search from a terminal, with the key left to the shell. */
export function searchCurl({ api, collection, request }: CurlSearch): string {
  const name = encodeURIComponent(collection)
  if (api === 'typesense') {
    const params = new URLSearchParams(Object.entries(request).map(([key, value]) => [key, String(value)]))
    return `curl -fsS ${shellQuote(`${POOL_URL}/collections/${name}/documents/search?${params}`)} \\\n  -H "X-TYPESENSE-API-KEY: $SEARCHHQ_SEARCH_KEY"`
  }
  const path = api === 'meilisearch' ? `/indexes/${name}/search` : `/v1/collections/${name}/search`
  return `curl -fsS -X POST ${shellQuote(`${POOL_URL}${path}`)} \\\n  -H "Authorization: Bearer $SEARCHHQ_SEARCH_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d ${shellQuote(JSON.stringify(request, null, 2))}`
}
