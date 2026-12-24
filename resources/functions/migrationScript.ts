import type { EngineId } from '../data/engines'
import { POOL_URL } from './searchCurl'

export interface MigrationRequest {
  from: EngineId
  source: string
  target: string
  /** The collection, or the index's uid. */
  name: string
}

const host = (url: string, fallback: string) => url.trim().replace(/\/+$/, '') || fallback

/**
 * A shell script that copies one collection to SearchHQ: through the API both
 * sides speak, or from Algolia's to the Meilisearch one, whose settings are the
 * nearest to Algolia's and which needs no schema. It stops at the first request that fails, and can be run again:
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
  return head + { typesense: TYPESENSE, meilisearch: MEILISEARCH, algolia: ALGOLIA }[from]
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

/** Needed by every script that writes through the Meilisearch API. */
const WRITE = `
# Needs jq. The target answers a write with a task, and only the task says
# whether the write worked: this waits for it, and stops when it failed.
write() {
  method=$1 path=$2 file=$3
  curl -sS --fail-with-body -X "$method" -H "Authorization: Bearer $SEARCHHQ_ADMIN_KEY" \\
    -H "Content-Type: application/json" --data-binary @"$file" \\
    "$TARGET$path" -o "$NAME-task.json" || { cat "$NAME-task.json" >&2; exit 1; }
  task=$(jq -r '.taskUid' "$NAME-task.json")
  while :; do
    curl -fsS -H "Authorization: Bearer $SEARCHHQ_ADMIN_KEY" "$TARGET/tasks/$task" -o "$NAME-task.json"
    case $(jq -r '.status' "$NAME-task.json") in
      succeeded) return ;;
      failed | canceled) jq -r '"\\(.type) failed: \\(.error.message)"' "$NAME-task.json" >&2; exit 1 ;;
    esac
    sleep 1
  done
}`

const MEILISEARCH = `${WRITE}

# 1. Create the index with the same primary key, unless an earlier run did
curl -fsS -H "Authorization: Bearer $MEILI_API_KEY" "$SOURCE/indexes/$NAME" |
  jq '{uid, primaryKey}' > "$NAME-index.json"
key=$(jq -r '.primaryKey // "" | @uri' "$NAME-index.json")
curl -fsS -o /dev/null -H "Authorization: Bearer $SEARCHHQ_ADMIN_KEY" \\
  "$TARGET/indexes/$NAME" 2>/dev/null || write POST /indexes "$NAME-index.json"

# 2. Copy the settings. The vectors come along, but nothing on the target makes
# new ones, so each embedder becomes one your own code sends vectors for
curl -fsS -H "Authorization: Bearer $MEILI_API_KEY" \\
  "$SOURCE/indexes/$NAME/settings" -o "$NAME-source.json"
vectors=
if jq -e '(.embedders // {}) != {}' "$NAME-source.json" > /dev/null; then
  vectors='&retrieveVectors=true'
fi
curl -fsS -H "Authorization: Bearer $MEILI_API_KEY" \\
  "$SOURCE/indexes/$NAME/documents?limit=1$vectors" -o "$NAME-page.json"
# One vector per document and embedder: the first, where there are several
first='def first: if type == "object" then .embeddings else . end
  | if type == "array" and (.[0] | type) == "array" then .[0] else . end;'
jq --slurpfile page "$NAME-page.json" "$first"'
  ($page[0].results[0]._vectors // {}) as $made
  | .embedders = ((.embedders // {}) | with_entries(
      (.value.dimensions // ($made[.key] | first | length)) as $size
      | .value = {source: "userProvided", dimensions: $size}))' \\
  "$NAME-source.json" > "$NAME-settings.json"
write PATCH "/indexes/$NAME/settings" "$NAME-settings.json"

# 3. Copy the documents, a page at a time
offset=0
while :; do
  curl -fsS -H "Authorization: Bearer $MEILI_API_KEY" \\
    "$SOURCE/indexes/$NAME/documents?limit=500&offset=$offset$vectors" -o "$NAME-page.json"
  count=$(jq '.results | length' "$NAME-page.json")
  [ "$count" -gt 0 ] || break
  jq -c "$first"'
    .results | map(if ._vectors then ._vectors |= (map_values(first) | with_entries(select(.value | length > 0))) else . end)' \\
    "$NAME-page.json" > "$NAME-documents.json"
  write POST "/indexes/$NAME/documents\${key:+?primaryKey=$key}" "$NAME-documents.json"
  offset=$((offset + count))
done

# 4. Compare what each side has
stored=$(curl -fsS -H "Authorization: Bearer $SEARCHHQ_ADMIN_KEY" \\
  "$TARGET/indexes/$NAME/documents?limit=1" | jq '.total')
if [ "$stored" != "$offset" ]; then
  echo "Read $offset documents, but the target has $stored." >&2
  exit 1
fi
echo "Copied $offset documents."`

const ALGOLIA = `${WRITE}

algolia() {
  curl -fsS -H "X-Algolia-Application-Id: $ALGOLIA_APP_ID" -H "X-Algolia-API-Key: $ALGOLIA_API_KEY" "$@"
}

# 1. Copy the settings that mean the same on both sides: what is searched, what
# can be filtered, and the custom ranking, which also becomes what can be sorted by
algolia "$SOURCE/1/indexes/$NAME/settings" -o "$NAME-source.json"
jq 'def inside: sub("^\\\\w+\\\\((?<name>.*)\\\\)$"; .name);
  [(.customRanking // [])[] | capture("^(?<way>asc|desc)\\\\((?<name>.*)\\\\)$")] as $ranking
  | {
      searchableAttributes: ([(.searchableAttributes // .attributesToIndex // [])[] | split(",")[] | gsub("^ +| +$"; "") | inside] | if . == [] then ["*"] else . end),
      filterableAttributes: ([(.attributesForFaceting // [])[] | inside] + ["_geo"] | unique),
      sortableAttributes: ([$ranking[].name] + ["_geo"] | unique),
      rankingRules: (["words", "typo", "proximity", "attribute", "sort", "exactness"] + [$ranking[] | "\\(.name):\\(.way)"])
    }' "$NAME-source.json" > "$NAME-settings.json"
write PATCH "/indexes/$NAME/settings" "$NAME-settings.json"

# 2. Copy the records, a page at a time. objectID stays the key of each one,
# and a place moves from _geoloc to _geo
count=0
echo '{"hitsPerPage":1000}' > "$NAME-cursor.json"
while :; do
  algolia -X POST -H "Content-Type: application/json" --data-binary @"$NAME-cursor.json" \\
    "$SOURCE/1/indexes/$NAME/browse" -o "$NAME-page.json"
  jq -c '.hits | map(if (._geoloc | type) == "object" then ._geo = ._geoloc | del(._geoloc) else . end)' \\
    "$NAME-page.json" > "$NAME-documents.json"
  here=$(jq 'length' "$NAME-documents.json")
  if [ "$here" -gt 0 ]; then
    write POST "/indexes/$NAME/documents?primaryKey=objectID" "$NAME-documents.json"
  fi
  count=$((count + here))
  jq -e '.cursor' "$NAME-page.json" > /dev/null || break
  jq '{cursor}' "$NAME-page.json" > "$NAME-cursor.json"
done

# 3. Compare what each side has
stored=$(curl -fsS -H "Authorization: Bearer $SEARCHHQ_ADMIN_KEY" \\
  "$TARGET/indexes/$NAME/documents?limit=1" | jq '.total')
if [ "$stored" != "$count" ]; then
  echo "Read $count records, but the target has $stored documents." >&2
  exit 1
fi
echo "Copied $count records."`
