import { POOL_URL } from './searchCurl'

export interface MigrationRequest {
  from: 'typesense' | 'meilisearch'
  source: string
  target: string
  /** The collection, or the index's uid. */
  name: string
}

const host = (url: string, fallback: string) => url.trim().replace(/\/+$/, '') || fallback

/**
 * A shell script that copies one collection to SearchHQ through the API both
 * sides speak. It stops at the first request that fails, and can be run again:
 * documents are replaced by id.
 */
export function migrationScript({ from, source, target, name }: MigrationRequest): string {
  const values = {
    source: host(source, 'https://old-search.example.com'),
    target: host(target, POOL_URL),
    name: name.trim() || 'products',
  }
  const quoted = (value: string) => `'${value.replaceAll('\'', '\'\\\'\'')}'`
  const head = `#!/bin/sh
set -eu
SOURCE=${quoted(values.source)}
TARGET=${quoted(values.target)}
NAME=${quoted(encodeURIComponent(values.name))}
`
  return head + (from === 'meilisearch' ? MEILISEARCH : TYPESENSE)
}

const TYPESENSE = `
# 1. Export the schema and every document
curl -fsS -H "X-TYPESENSE-API-KEY: $TYPESENSE_API_KEY" \\
  "$SOURCE/collections/$NAME" -o "$NAME-schema.json"
curl -fsS -H "X-TYPESENSE-API-KEY: $TYPESENSE_API_KEY" \\
  "$SOURCE/collections/$NAME/documents/export" -o "$NAME.jsonl"

# 2. Create the collection, unless an earlier run already did
curl -fsS -o /dev/null -H "X-TYPESENSE-API-KEY: $SEARCHHQ_ADMIN_KEY" \\
  "$TARGET/collections/$NAME" 2>/dev/null ||
curl -fsS -o /dev/null -X POST -H "X-TYPESENSE-API-KEY: $SEARCHHQ_ADMIN_KEY" \\
  -H "Content-Type: application/json" --data-binary @"$NAME-schema.json" \\
  "$TARGET/collections"

# 3. Import the documents. The answer has a line for each one
curl -fsS -X POST -H "X-TYPESENSE-API-KEY: $SEARCHHQ_ADMIN_KEY" \\
  -H "Content-Type: text/plain" -T "$NAME.jsonl" \\
  "$TARGET/collections/$NAME/documents/import?action=upsert" -o "$NAME-import.jsonl"
if grep '"success":false' "$NAME-import.jsonl"; then
  echo "The documents above were refused." >&2
  exit 1
fi
echo "Imported $(grep -c '"success":true' "$NAME-import.jsonl") documents."`

const MEILISEARCH = `
# 1. Copy the settings, which also creates the index (needs jq)
curl -fsS -H "Authorization: Bearer $MEILI_API_KEY" \\
  "$SOURCE/indexes/$NAME/settings" -o "$NAME-settings.json"
curl -fsS -o /dev/null -X PATCH -H "Authorization: Bearer $SEARCHHQ_ADMIN_KEY" \\
  -H "Content-Type: application/json" --data-binary @"$NAME-settings.json" \\
  "$TARGET/indexes/$NAME/settings"

# 2. Copy the documents, a page at a time
offset=0
while :; do
  curl -fsS -H "Authorization: Bearer $MEILI_API_KEY" \\
    "$SOURCE/indexes/$NAME/documents?limit=1000&offset=$offset" -o "$NAME-page.json"
  count=$(jq '.results | length' "$NAME-page.json")
  [ "$count" -gt 0 ] || break
  jq '.results' "$NAME-page.json" | curl -fsS -o /dev/null -X POST \\
    -H "Authorization: Bearer $SEARCHHQ_ADMIN_KEY" \\
    -H "Content-Type: application/json" --data-binary @- \\
    "$TARGET/indexes/$NAME/documents"
  offset=$((offset + count))
done
echo "Copied $offset documents."`
