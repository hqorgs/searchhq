import type { KeyAction } from '../../app/Support/apiKeys'
import type { SearchhqConfig } from '../../config/searchhq'
import type { DocPage } from './docs'
import type { EngineOperation } from './engineApi'
import { MOST_MANAGEMENT_KEYS } from '../../app/Support/managementKeys'
import searchhq from '../../config/searchhq'
import { engineOperations } from './engineApi'

/**
 * The longer guides of the docs. What SearchHQ decides (plans, key limits,
 * roles) is read from config/searchhq.ts. What the engine decides is written
 * here, and tests/feature/docs-samples.test.ts asks a real engine about it.
 */

const count = (n: number): string => n.toLocaleString('en-US')
const code = (text: string): string => `\`${text}\``
const listOf = (words: string[], last = 'and'): string => words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} ${last} ${words.at(-1)}`

const { keys, pool } = searchhq
const plans = Object.values(pool.tiers)
const free = pool.tiers.free

const overlap = (seconds: number): string => {
  if (seconds === 0)
    return 'none'
  const hours = seconds / 3600
  return hours % 24 === 0 ? `${hours / 24} ${hours === 24 ? 'day' : 'days'}` : `${hours} ${hours === 1 ? 'hour' : 'hours'}`
}

/** What each action allows. A new action fails typecheck until it is described. */
const ACTIONS: Record<KeyAction, string> = {
  'search': 'Search, through any of the three APIs',
  'documents:read': 'Fetch, list and export documents',
  'documents:write': 'Add, change, import and delete documents',
  'collections:read': 'Read schemas, document counts and aliases',
  'collections:write': 'Create, change and delete collections, their settings, presets and stopwords, and choose which synonym and curation sets they use',
  'aliases:write': 'Create, move and delete aliases',
  'synonyms:write': 'Create, change and delete synonym sets',
  'curation:write': 'Create, change and delete curation sets',
  'usage:read': 'Read usage from `https://searchhq.org/api/v1/usage`',
}

/** What each permission in config/searchhq.ts lets a role do. */
const PERMISSIONS: Record<keyof SearchhqConfig['teamPermissions'], string> = {
  'projects.view': 'See projects, collections, documents, analytics and clusters',
  'projects.manage': 'Create and archive projects; change collections, documents, synonyms and curations',
  'projects.delete': 'Delete archived projects for good',
  'keys.view': 'See API keys, without their full value',
  'keys.manage': 'Create, change, rotate and revoke API keys, and search in the playground',
  'clusters.manage': 'Plan, resize and remove dedicated clusters',
  'members.manage': 'Invite and remove members, and change their roles',
  'settings.manage': 'Change the team\'s settings',
  'audit.view': 'Read and export the audit log',
  'billing.view': 'See the plan, usage and invoices',
  'billing.manage': 'Change the plan, spend cap and payment details',
}
const ROLES = ['owner', 'admin', 'member', 'viewer', 'billing']

const apis: EngineOperation['api'][] = ['Native API', 'Typesense API', 'Meilisearch API']
const requestLine = ({ method, path }: EngineOperation): string => code(`${method.toUpperCase()} ${path}`)

export const searchGuides: DocPage[] = [
  {
    slug: 'api-reference',
    title: 'API reference',
    category: 'APIs',
    summary: 'The engine\'s requests, what each one does and what your key must be allowed to do.',
    sections: [
      {
        heading: 'Address and key',
        body: 'Send requests to `https://pool.searchhq.org`. The native API takes the key as `Authorization: Bearer <key>` or `X-API-Key`, the Typesense API as `X-TYPESENSE-API-KEY`, and the Meilisearch API as `Authorization: Bearer <key>`. An admin key may do everything below; a scoped key needs the action named beside the request. The same list, with an example body for every request, is at [/api/openapi.json](/api/openapi.json) as OpenAPI 3.1.',
      },
      ...apis.map(api => ({
        heading: api,
        body: {
          'Native API': 'What zig-search calls its own. It has every feature. Synonym and curation sets are made with the Typesense API, and work here too.',
          'Typesense API': 'The same collections, with Typesense\'s addresses and answers. The Typesense client libraries send these.',
          'Meilisearch API': 'The same collections as indexes, with Meilisearch\'s addresses and answers. The Meilisearch client libraries send these.',
        }[api],
        table: {
          columns: ['Request', 'What it does', 'Key action'],
          rows: engineOperations.filter(operation => operation.api === api).map(operation => [requestLine(operation), operation.summary, operation.action ? code(operation.action) : 'No key needed']),
        },
      })),
      {
        heading: 'What to put in the address',
        body: 'The native search takes many more parameters. They are on the page about [filters, sorting and facets](/docs/filters-sorting-facets).',
        table: {
          columns: ['Request', 'Parameter', 'Meaning'],
          rows: engineOperations.flatMap(operation => Object.entries(operation.query ?? {}).map(([name, meaning]) => [requestLine(operation), code(name), meaning])),
        },
      },
    ],
  },
  {
    slug: 'filters-sorting-facets',
    title: 'Filters, sorting and facets',
    category: 'APIs',
    summary: 'Narrow results by price, category or place, choose their order, and count the values in them.',
    sections: [
      {
        heading: 'Give the collection columns',
        body: 'You search text in `fields`, and filter, sort and count by `columns`. A column is `int`, `float`, `keyword` (text compared as a whole) or `geo` (a latitude and a longitude). A name can be in both lists. A document may leave a column out, or give a list of values for it.',
        codeLabel: 'Native API · Columns and documents',
        code: `PUT /v1/collections/shops
Authorization: Bearer $SEARCHHQ_ADMIN_KEY

{"fields":["name"],"columns":[{"name":"city","type":"keyword"},{"name":"tags","type":"keyword"},{"name":"price","type":"float"},{"name":"rating","type":"int"},{"name":"place","type":"geo"}]}

POST /v1/collections/shops/documents
Authorization: Bearer $SEARCHHQ_ADMIN_KEY
Content-Type: application/x-ndjson

{"id":"1","name":"Corner coffee","city":"Paris","tags":["wifi","terrace"],"price":3.5,"rating":5,"place":[48.8567,2.3508]}
{"id":"2","name":"Station coffee","city":"Berlin","tags":["wifi"],"price":2.8,"rating":4,"place":[52.525,13.369]}
{"id":"3","name":"Coffee van","price":2.5,"rating":3}`,
      },
      {
        heading: 'Filter',
        body: 'A keyword matches when the whole value is the same, capitals included. When a document has several values, one that matches is enough. `!=` and `NOT` also let through documents without a value, so add `city EXISTS` to leave those out. Put a value with spaces or signs in quotes: `city = "New York"`.',
        codeLabel: 'Native API · A filter',
        code: `POST /v1/collections/shops/search
Authorization: Bearer $SEARCHHQ_SEARCH_KEY

{"q":"coffee","filter":"price < 4 AND (rating >= 4 OR tags = terrace)"}`,
      },
      {
        heading: 'The same filter in each API',
        body: 'Each API has its own way to write a filter. In the Meilisearch API, places are in a field named `_geo`, and only the fields listed in the index\'s `filterableAttributes` can be filtered.',
        table: {
          columns: ['Native', 'Typesense', 'Meilisearch'],
          rows: [
            ['`city = Paris`', '`city:=Paris`', '`city = Paris`'],
            ['`city != Paris`', '`city:!=Paris`', '`city != Paris`'],
            ['`city IN [Paris, Berlin]`', '`city:=[Paris,Berlin]`', '`city IN [Paris, Berlin]`'],
            ['`price <= 3`', '`price:<=3`', '`price <= 3`'],
            ['`city = Paris AND price < 4`', '`city:=Paris && price:<4`', '`city = Paris AND price < 4`'],
            ['`city = Paris OR price < 3`', '`city:=Paris || price:<3`', '`city = Paris OR price < 3`'],
            ['`geo_radius(place, 48.85, 2.35, 5000)`', '`place:(48.85, 2.35, 5 km)`', '`_geoRadius(48.85, 2.35, 5000)`'],
          ],
        },
      },
      {
        heading: 'Near a place',
        body: '`geo_radius(place, 48.85, 2.35, 5000)` keeps what is within 5,000 metres of a point, given as latitude and longitude. `geo_box(place, 48, 2, 49, 3)` keeps what is between two corners. To put the nearest first, sort by the column, `@`, the latitude, a colon and the longitude.',
        codeLabel: 'Native API · Nearest first',
        code: `POST /v1/collections/shops/search
Authorization: Bearer $SEARCHHQ_SEARCH_KEY

{"q":"coffee","filter":"geo_radius(place, 48.85, 2.35, 5000)","sort":"place@48.85:2.35"}`,
      },
      {
        heading: 'Sort',
        body: 'Without `sort`, the best match comes first. Give one or more columns, separated by commas, to choose another order. A `-` before a name puts the highest first, and `relevance` stands for how well the text matches, so `"sort":"relevance,-rating"` settles ties by rating.',
        codeLabel: 'Native API · Best rated, then cheapest',
        code: `POST /v1/collections/shops/search
Authorization: Bearer $SEARCHHQ_SEARCH_KEY

{"q":"coffee","sort":"-rating,price"}`,
      },
      {
        heading: 'Count values with facets',
        body: '`facets` names the columns to count. The answer lists, for each, the ten most common values with how many results have them, and `distinct`, the number of different values. The counts cover every result, not just the page you asked for.',
        codeLabel: 'Native API · Facets',
        code: `POST /v1/collections/shops/search
Authorization: Bearer $SEARCHHQ_SEARCH_KEY

{"q":"coffee","facets":"city,tags","limit":10}`,
      },
      {
        heading: 'Every search parameter',
        body: 'The native search takes these, in the address of a `GET` or as JSON in a `POST`. A name it does not know is an error, so a typing mistake does not go unnoticed. `vector`, `hybrid` and `field_weights` need a `POST`.',
        table: {
          columns: ['Parameter', 'Meaning'],
          rows: [
            ['`q`', 'The text to search for. Leave it empty to get everything the filter lets through.'],
            ['`fields`', 'The fields to search, separated by commas. All of them when left out.'],
            ['`prefix`', 'Whether the last word may be the start of a longer one. On when left out.'],
            ['`typos`', 'How many typing mistakes a word may have, 0 to 2. 2 when left out; short words allow fewer.'],
            ['`filter`', 'Which documents may be found.'],
            ['`sort`', 'The order, as columns separated by commas.'],
            ['`facets`', 'Columns to count values of, separated by commas.'],
            ['`limit`', 'How many results to return, 10 when left out and 1,000 at most.'],
            ['`offset`', 'How many to pass over first, 10,000 at most.'],
            ['`count`', '`true` counts every result. Otherwise `found` may be a low estimate, and `found_exact` says so.'],
            ['`group_by`', 'A column to group by, so that one value does not fill the page.'],
            ['`group_limit`', 'How many results each group may have, 1 when left out.'],
            ['`split_join`', 'Whether "note book" also finds "notebook", and the other way around. On when left out.'],
            ['`drop_words`', 'Whether to leave a word out when no document has them all. On when left out.'],
            ['`infix`', 'Finds text inside words: `off`, `fallback` (only when nothing else is found) or `always`.'],
            ['`synonyms`', 'Whether the collection\'s [synonyms](/docs/synonyms-and-curation) apply. On when left out.'],
            ['`curations`', 'Whether its curation rules apply. On when left out; they never apply to a search with a `vector`.'],
            ['`highlight`', 'Fields to mark the matches in, separated by commas.'],
            ['`timeout_ms`', 'How long the search may take, 1,000 when left out and 10,000 at most. When time runs out the answer holds what was found, with `partial` set to `true`.'],
            ['`bm25`', '`true` ranks by how often the words occur and how rare they are.'],
            ['`explain`', '`true` adds to each result how it was scored.'],
            ['`field_weights`', 'How much each field counts for.'],
            ['`vector`', 'A vector to search by. See [vector and hybrid search](/docs/vectors-and-hybrid).'],
            ['`hybrid`', 'How text and vector results are put together.'],
          ],
        },
      },
    ],
  },
  {
    slug: 'synonyms-and-curation',
    title: 'Synonyms and curation',
    category: 'APIs',
    summary: 'Let different words find the same documents, and choose which documents come first for a search.',
    sections: [
      {
        heading: 'Where they work',
        body: 'Synonyms and curations are kept in sets. A collection uses the sets you attach to it, and one set can serve several collections. The sets apply to searches through the Typesense API and the native API. In the native API, `synonyms=false` and `curations=false` leave them out. Two things differ there: curations do not apply to a search with a `vector`, and curation rules with `tags` do not apply at all. The Meilisearch API has synonyms of its own, in the index settings.',
      },
      {
        heading: 'Make a synonym set',
        body: 'Words listed together find each other. Add `root` to make it one way: `{"id":"small-dogs","root":"dog","synonyms":["puppy","terrier"]}` lets a search for dog find puppies, and a search for puppy find only puppies. A `PUT` replaces the whole set; `PUT /synonym_sets/{set}/items/{id}` changes one rule. Then attach the set to a collection.',
        codeLabel: 'Typesense API · Synonyms',
        code: `PUT /v1/collections/clothes
Authorization: Bearer $SEARCHHQ_ADMIN_KEY

{"fields":["name"]}

POST /v1/collections/clothes/documents
Authorization: Bearer $SEARCHHQ_ADMIN_KEY
Content-Type: application/x-ndjson

{"id":"1","name":"Blue trousers"}
{"id":"2","name":"Linen pants"}

PUT /synonym_sets/clothes
X-TYPESENSE-API-KEY: $SEARCHHQ_ADMIN_KEY

{"items":[{"id":"trousers","synonyms":["trousers","pants","slacks"]}]}

PATCH /collections/clothes
X-TYPESENSE-API-KEY: $SEARCHHQ_ADMIN_KEY

{"synonym_sets":["clothes"]}

GET /collections/clothes/documents/search?q=slacks&query_by=name
X-TYPESENSE-API-KEY: $SEARCHHQ_SEARCH_KEY`,
      },
      {
        heading: 'Pin and hide documents',
        body: 'A curation rule names a search and what to do with it. `match` is `exact` for that search alone, or `contains` for any search with those words in it. `includes` puts documents at a position, counted from 1, and `excludes` hides them.',
        codeLabel: 'Typesense API · Curation',
        code: `PUT /curation_sets/clothes
X-TYPESENSE-API-KEY: $SEARCHHQ_ADMIN_KEY

{"items":[{"id":"linen-first","rule":{"query":"trousers","match":"exact"},"includes":[{"id":"2","position":1}]}]}

PATCH /collections/clothes
X-TYPESENSE-API-KEY: $SEARCHHQ_ADMIN_KEY

{"curation_sets":["clothes"]}

GET /collections/clothes/documents/search?q=trousers&query_by=name
X-TYPESENSE-API-KEY: $SEARCHHQ_SEARCH_KEY`,
      },
      {
        heading: 'In the dashboard',
        body: 'The Relevance page edits both without any code, and shows the results of a rule before you save it. It keeps one set of each kind for a collection, under the collection\'s name. A change counts from the next search; nothing is indexed again. Export rules saves every rule of a collection as one JSON file, and Import rules reads such a file, or the synonyms and overrides you exported from Typesense, into any collection. When one rule in the file is wrong, none is stored.',
      },
      {
        heading: 'Coming from an older Typesense',
        body: 'Typesense 30 replaced the older addresses `/collections/{collection}/synonyms` and `/collections/{collection}/overrides` with these sets. SearchHQ has the sets only, so requests to the older addresses answer 404.',
      },
    ],
  },
  {
    slug: 'api-keys',
    title: 'API keys and what they may do',
    category: 'APIs',
    summary: 'Admin, search-only and scoped keys, how to replace one safely, and keys that show each visitor only their own documents.',
    sections: [
      {
        heading: 'Three types of key',
        body: `Every key belongs to one project. The full key is shown once, when you create it. SearchHQ keeps a one-way hash of it and a short hint; the search engine keeps a copy, because scoped keys and tenant tokens are signed with it. A project can have ${keys.maxPerProject} active keys. Creating or rotating one needs a verified email address.`,
        table: {
          columns: ['Type', 'Starts with', 'What it does'],
          rows: [
            ['Admin', '`searchhq_sk_`', 'Everything in the project. Keep it on your servers.'],
            ['Search-only', '`searchhq_pk_`', 'Searches, and nothing else. Safe in a web page or an app.'],
            ['Scoped', '`searchhq_sk_`', 'The actions you choose, and nothing else. Keep it on your servers.'],
          ],
        },
      },
      {
        heading: 'Actions of a scoped key',
        body: 'A scoped key does exactly what you choose. One action does not bring another with it: a key that may write documents cannot read them back unless you add `documents:read`.',
        table: { columns: ['Action', 'What it allows'], rows: Object.entries(ACTIONS).map(([action, meaning]) => [code(action), meaning]) },
      },
      {
        heading: 'Limit a key to collections, web sites, IP addresses or a date',
        body: `A key can be limited to at most ${keys.maxCollectionsPerKey} collections. End a name with \`*\` to match every collection that starts with it, as in \`products*\`. Give a key an expiry date and it stops working then. A search-only key can also be limited to the web sites it is used on: list each as \`https://www.example.com\`, or \`https://*.example.com\` for every subdomain. Browsers say which site a page is from, so this keeps other sites from using your key; a program outside a browser can claim to be any site.${pool.enforcesKeyLimits.ips ? ' An admin or scoped key can be limited to the IP addresses your servers call from: list each as `203.0.113.10`, or a range as `203.0.113.0/24`. IPv6 works too, so list both if your server uses both. From any other address the key is refused with 403.' : ' Limits to IP addresses are not available yet.'} To change the limits of a key, rotate it.`,
      },
      {
        heading: 'Replace a key without an interruption',
        body: `Rotating makes a new key that may do the same, and lets the old one work a while longer so you can move to the new one. Choose how long: ${listOf(keys.rotationOverlapChoices.map(overlap), 'or')}. You can also change the actions, collections, web sites, IP addresses and expiry of the new key as you rotate. A key can be rotated once; after that, rotate the key that replaced it. An expired or revoked key cannot be rotated. Revoking stops a key at once.`,
      },
      {
        heading: 'Show visitors only their own documents',
        body: 'Sign a key on your server that carries a filter, and give each visitor their own. The engine adds the filter to every search made with it. In the Typesense API this is a scoped search key: sign it with a search-only key, and add `"expires_at"` with a time in seconds to make it end. It works for `/collections/{collection}/documents/search` and `/multi_search`. In the Meilisearch API it is a tenant token, a JWT signed with HS256. There is a function that signs a scoped key on the page about [web components](/docs/web-component#limit-what-each-visitor-can-find). For a single customer, the API keys page makes one in your browser, without sending either key to us.',
      },
    ],
  },
  {
    slug: 'management-api',
    title: 'Manage projects from CI or Terraform',
    category: 'APIs',
    summary: 'A management key creates projects, API keys and collections without anyone signing in.',
    sections: [
      {
        heading: 'Make a management key',
        body: `Owners and admins make them in Settings. A management key belongs to the team, not to the person who made it, so it keeps working when they leave. It is shown once. A team can have ${MOST_MANAGEMENT_KEYS} at a time. Give one an end date if the job has one, and revoke it when it is no longer needed.`,
        table: {
          columns: ['Access', 'What it does'],
          rows: [
            ['Read', 'Lists projects, API keys and collections, and exports documents'],
            ['Read and write', 'Also creates and changes them, archives projects, and makes and revokes API keys'],
            ['Everything', 'Also deletes archived projects for good'],
          ],
        },
      },
      {
        heading: 'Send it with a request',
        body: 'Send the key as a bearer token to `https://searchhq.org/api/projects` and the addresses below it. The answer to the second request holds a new API key for your app; it is in that answer only. [openapi.json](/api/openapi.json) lists every request and its fields.',
        codeLabel: 'Shell',
        code: `project=$(curl -sS https://searchhq.org/api/projects \\
  -H "Authorization: Bearer $SEARCHHQ_MANAGEMENT_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"name":"Storefront staging"}' | jq -r .data.uuid)

curl -sS "https://searchhq.org/api/projects/$project/keys" \\
  -H "Authorization: Bearer $SEARCHHQ_MANAGEMENT_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"name":"Website","type":"search"}'`,
      },
      {
        heading: 'With Terraform',
        body: 'There is no SearchHQ provider yet. A provider that talks to any REST API can manage projects and collections with the same requests. An API key it creates ends up in the Terraform state, so keep that state private.',
      },
      {
        heading: 'What it cannot do',
        body: 'A management key gets no answer about billing, members, team settings, clusters or the audit log, and it cannot make or revoke other management keys. The search engine refuses it: searching and sending documents in bulk take an [API key](/docs/api-keys) of the project. The audit log names the key for everything it changes.',
      },
    ],
  },
  {
    slug: 'limits-and-errors',
    title: 'Limits and errors',
    category: 'APIs',
    summary: 'What each plan allows, how large a request may be, and what to do about each error.',
    sections: [
      {
        heading: 'What each plan allows',
        body: 'Documents, collections and searches a second are counted for each project on its own, across all of its keys. Searches a month are counted for the whole team. Archived projects do not count.',
        table: {
          columns: ['Plan', 'Projects', 'Collections a project', 'Documents a project', 'Searches a second', 'Searches a month'],
          rows: plans.map(plan => [`${plan.name}${plan.comingSoon && !pool.paidTiersEnabled ? ' (coming soon)' : ''}`, count(plan.maxProjects), count(plan.maxCollections), count(plan.maxDocuments), count(plan.searchesPerSecond), count(plan.includedSearches)]),
        },
      },
      {
        heading: 'What one request may hold',
        body: 'These are the same on every plan.',
        table: {
          columns: ['What', 'Limit'],
          rows: [
            ['The name of a collection or alias', '1 to 64 letters, digits, `_` and `-`'],
            ['One request to the engine', '64 MB'],
            ['Results in one native search', '1,000, after passing over 10,000 at most'],
            ['Results in one Typesense search', '250'],
            ['Documents in one page of a list', '10,000'],
            ['Time for one native search', '10 seconds, and 1 second unless you ask for more'],
          ],
        },
      },
      {
        heading: 'Errors',
        body: 'A native error is `{"error":{"code":"not_found","message":"..."}}`. The Typesense and Meilisearch APIs answer with the same status in the form their client libraries expect: a `message`, and for Meilisearch also a `code` and a `type`.',
        table: {
          columns: ['Status', 'Code', 'What happened, and what to do'],
          rows: [
            ['400', '`invalid_parameter`', 'A parameter is unknown, or its value makes no sense. The message says which, or where a filter stops making sense.'],
            ['400', '`bad_request`', 'The request cannot be carried out as it is written, for example because it filters by a column the collection does not have.'],
            ['401', '`unauthorized`', 'There is no key, or it is wrong, expired or revoked.'],
            ['403', '`forbidden`', 'The key may not do this, or not to this collection. Give it the action, or use another key.'],
            ['403', '`quota_exceeded`', 'The project has all the documents or collections its plan allows. Delete some, or change plan.'],
            ['404', '`not_found`', 'There is no such collection, document or alias.'],
            ['409', '`exists`', 'The name is taken.'],
            ['410', '`moved`', 'The collection changed while you were reading its list of documents. Start the list again.'],
            ['413', '`body_too_large`', 'Send the documents in smaller parts.'],
            ['429', '`rate_limited`', 'More searches a second than the plan allows. Wait the seconds in the `Retry-After` header, then try again.'],
            ['503', '`busy`', 'Another write to the collection is still going on. Try again shortly.'],
          ],
        },
      },
      {
        heading: 'Trying again',
        body: 'It is safe to send documents again: one with an `id` that exists takes the place of the old one. After a 429, a 5xx or no answer at all, wait and send the same request again, a little longer each time. Any other 4xx fails the same way until you change the request.',
      },
    ],
  },
  {
    slug: 'import-and-export',
    title: 'Import and export documents',
    category: 'APIs',
    summary: 'Send documents in batches, change part of a document, upload a file, and take everything out again.',
    sections: [
      {
        heading: 'Send documents in batches',
        body: 'Put one JSON object on each line. The answer counts what happened: `put` were stored, `failed` could not be read, and `refused` did not fit in your plan. `errors` names the line of each failure. The rest of the batch is stored all the same, so check `failed` and `refused` even when the status is 200. A value that does not fit its column, like a word in an `int`, is kept in the document but cannot be filtered by; `mistyped` lists those. Every document needs an `id`; one that exists already is replaced.',
        codeLabel: 'Native API · A batch',
        code: `PUT /v1/collections/books
Authorization: Bearer $SEARCHHQ_ADMIN_KEY

{"fields":["title","author"],"columns":[{"name":"year","type":"int"}]}

POST /v1/collections/books/documents
Authorization: Bearer $SEARCHHQ_ADMIN_KEY
Content-Type: application/x-ndjson

{"id":"1","title":"Moby-Dick","author":"Herman Melville","year":1851}
{"id":"2","title":"Middlemarch","author":"George Eliot","year":1871}`,
      },
      {
        heading: 'Change part of a document',
        body: 'The Typesense import takes an `action`: `create` keeps a document that exists, `upsert` replaces it, `update` changes only the values you send, and `emplace` does the same but also adds a document that is new. It answers with one line for each document.',
        codeLabel: 'Typesense API · Update one value',
        code: `POST /collections/books/documents/import?action=update
X-TYPESENSE-API-KEY: $SEARCHHQ_ADMIN_KEY

{"id":"1","year":1852}`,
      },
      {
        heading: 'Upload a file',
        body: 'On the Collections page you can choose a file of JSON lines, a JSON array, CSV or TSV. It is read in your browser and sent in batches, and every line that could not be stored is listed with the reason. Uploading needs a verified email address.',
      },
      {
        heading: 'Take everything out',
        body: 'Your documents come out as you put them in, one JSON object on each line. The Collections page has the same export as a button. For a page at a time, use `GET /v1/collections/{collection}/documents`: send the `X-Next` header of one answer as `after` in the next request, until there is none.',
        codeLabel: 'Shell · Export a collection',
        code: `curl https://pool.searchhq.org/collections/books/documents/export \\
  -H "X-TYPESENSE-API-KEY: $SEARCHHQ_ADMIN_KEY" \\
  -o books.jsonl`,
      },
      {
        heading: 'Load a new version beside the old one',
        body: 'To replace everything without a gap, import into a new collection and then move an alias to it. Searches by the alias see the old documents until that moment and the new ones after it. There is an example on the page about the [native API](/docs/native-api).',
      },
      {
        heading: 'Change the fields of a collection',
        body: 'Change fields on the Collections page adds, drops or retypes text fields and columns, and says what will happen before you agree. The documents stay and are indexed again by the new fields. Stemming and the vector field are fixed when a collection is made. To try a change first, copy the collection there, with its rules, into the same project or another one, change the copy, and move an alias to it on the Aliases & presets page.',
      },
      {
        heading: 'Delete what a filter finds',
        body: 'The Collections page counts the documents a filter finds, shows you the number, and deletes them once you agree. The Typesense API does it with `DELETE /collections/{collection}/documents?filter_by=`.',
      },
      {
        heading: 'Name search parameters and stopwords',
        body: 'A preset keeps parameters of the Typesense API under a name, so an app sends `preset=listing` and you change what that means without a release. A stopword set holds words a search leaves out, and a search uses it with `stopwords=english`. Both are on the Aliases & presets page and belong to the whole project.',
      },
    ],
  },
]

export const dashboardGuides: DocPage[] = [
  {
    slug: 'playground',
    title: 'Playground and analytics',
    category: 'Dashboard',
    summary: 'Try searches on your own documents, turn one into a request or a rule, and see what is searched.',
    sections: [
      {
        heading: 'Try a search',
        body: 'Choose a collection and search it by text, by vector or both. Set the filter, order, facets and number of typing mistakes, and pick the native or the Typesense API. Your synonyms apply to both, and so do your curations when you search by text alone. Playground searches count toward your plan like any other. Owners, admins and members can use it.',
      },
      {
        heading: 'Keep what you found',
        body: 'The page\'s address holds the search, so you can save it or send it to a teammate. Show curl gives the same search as a command for your terminal. From a result you can start a curation that pins or hides it, and finish it on the Relevance page.',
      },
      {
        heading: 'What Analytics shows',
        body: 'Searches a day covers everything the engine served for the project, through any API or the playground, and is updated every few minutes. The engine does not report the words of API searches. You see those for playground searches, and for our search widget [once you turn it on](/docs/web-component#see-what-visitors-search-for).',
      },
    ],
  },
  {
    slug: 'teams-and-roles',
    title: 'Teams and roles',
    category: 'Dashboard',
    summary: 'Invite people, and choose what each of them can see and change.',
    sections: [
      {
        heading: 'Projects belong to a team',
        body: 'Signing up creates your own team with a first project. You can be in several teams, and switch between them at the top of the dashboard. Plans, projects, keys and the audit log belong to the team. Creating a project needs a verified email address.',
      },
      {
        heading: 'What each role can do',
        body: 'Invite people from the Members page by email, with a role. An owner can hand the team to another member in Settings.',
        table: {
          columns: ['', ...ROLES.map(role => role[0]!.toUpperCase() + role.slice(1))],
          rows: Object.entries(PERMISSIONS).map(([permission, meaning]) => [meaning, ...ROLES.map(role => (searchhq.teamPermissions[permission as keyof typeof PERMISSIONS] as readonly string[]).includes(role) ? 'Yes' : 'No')]),
        },
      },
      {
        heading: 'Require two-factor authentication',
        body: 'Everyone can turn on two-factor authentication under Account. Owners and admins can require it of the whole team in Settings, once they use it themselves. A member who has not set it up then sees nothing of the team until they do. They can still leave it or open another team. API keys belong to the team and keep working.',
      },
    ],
  },
  {
    slug: 'usage-and-billing',
    title: 'Usage, limits and billing',
    category: 'Dashboard',
    summary: 'What counts as a search, what happens at the limit, and how to cap what you spend.',
    sections: [
      {
        heading: 'What counts',
        body: 'Every search that is answered counts as one, whichever API it comes through, and so does each search inside a `multi_search`. One that is refused, for a mistake in it or a missing collection, does not count. Playground searches count too. Adding, changing and exporting documents does not. The count starts again each calendar month.',
      },
      {
        heading: 'When you reach the limit',
        body: `${free.name} includes ${count(free.includedSearches)} searches a month and never bills you. We send an email at 80% and at 100%. Past that, searching in the dashboard stops until the next month, and searches through the API keep working. We also send an email when a project has 80% and 100% of the documents your plan allows; past that, new documents are not stored, and searching goes on as before. These emails go to the team's billing address, or to its owner and billing members when there is none.`,
      },
      {
        heading: 'Buying, changing and cancelling',
        body: `${pool.paidTiersEnabled ? '' : 'Paid plans are not open yet. Once they are, this is how they work. '}Owners and billing members buy a plan on the Billing page, and pay by card on a page from Stripe. The first month costs only the part that is left of it, and each later one is charged on the 1st. A larger plan starts at once and you pay the difference for the rest of the month. A smaller one, or cancelling, starts with the next month. If a payment fails, your plan stays while the card is tried again, and the Billing page says so. After the last try the team moves to ${free.name} when the month ends.`,
      },
      {
        heading: 'Paid plans and the spend cap',
        body: `${pool.paidTiersEnabled ? '' : 'Paid plans are not open yet. '}On a paid plan, searches past the allowance are billed in blocks of 100,000, at the rate on the [pricing page](/pricing). Set a monthly spend cap on the Billing page and we email you at 80% and 100% of it. At the cap, searching in the dashboard stops. API searches go straight to the engine, so they keep working and are still billed.`,
      },
      {
        heading: 'Invoices',
        body: 'Each month closes into an invoice on the Billing page, which you can print or save as a CSV file. Fill in your company, address and tax number there and they appear on it. An invoice keeps the details it closed with. One that closed while they were empty shows the ones you have now.',
      },
    ],
  },
]

export const connectGuide: DocPage = {
  slug: 'connect-a-stacks-app',
  title: 'Connect a Stacks app',
  category: 'SDKs',
  summary: 'One command gives your Stacks app a project and the keys to use it.',
  sections: [
    {
      heading: 'Run the command',
      body: 'In your app\'s folder, run the command and approve it in the browser page it opens. Type the code from your terminal there, so you know it is your own request. You need a verified email address and a role that can manage keys. Add `--env production` to write the keys to `.env.production` as well.',
      codeLabel: 'Shell',
      code: `buddy hq:connect searchhq

# also for a deploy to production
buddy hq:connect searchhq --env production`,
    },
    {
      heading: 'What it sets up',
      body: 'It uses your team\'s project with the same name as the app, or makes one if your plan has room. Two new keys go into your `.env`. Each time you run the command it makes a new pair; the old ones keep working until you revoke them on the API keys page, where all of them are listed.',
      table: {
        columns: ['Variable', 'What it is'],
        rows: [
          ['`SEARCHHQ_KEY`', 'Writes and reads documents and collections, and searches. Keep it on your server.'],
          ['`SEARCHHQ_READ_KEY`', 'Searches, and reads collections and usage'],
          ['`SEARCHHQ_PROJECT_ID`', 'The project the keys belong to'],
        ],
      },
    },
    {
      heading: 'Read your usage',
      body: 'The read key also answers how much of your plan is used: searches this month, and the project\'s documents and collections.',
      codeLabel: 'Shell',
      code: `curl https://searchhq.org/api/v1/usage \\
  -H "Authorization: Bearer $SEARCHHQ_READ_KEY"`,
    },
  ],
}
