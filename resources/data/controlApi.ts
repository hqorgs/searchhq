import type { JsonSchema } from './engineApi'
import { KEY_ACTIONS, KEY_TYPES } from '../../app/Support/apiKeys'
import { KEY_ACCESSES } from '../../app/Support/managementKeys'
import { WEBHOOK_EVENTS } from './webhookEvents'

/**
 * The control plane's operations (routes/api.ts) as /api/openapi.json
 * describes them: what each takes and answers. The paths and their ids come
 * from the routes themselves (app/Actions/OpenApiAction.ts), and
 * tests/feature/openapi.test.ts reads every action to see that nothing it
 * takes or refuses is left out here.
 */
export interface ControlOperation {
  summary: string
  /** Descriptions of the query parameters. */
  query?: Record<string, string>
  /** The fields of the JSON body. */
  body?: Record<string, JsonSchema>
  required?: string[]
  /** Whether the route has a limit of requests a minute. */
  limited?: true
  returns?: string
  success?: number
  /** Answers beside the usual ones: a status and why. */
  also?: Record<number, string>
}

const text = (description: string, more: JsonSchema = {}): JsonSchema => ({ type: 'string', description, ...more })
const whole = (description: string, more: JsonSchema = {}): JsonSchema => ({ type: 'integer', description, ...more })
const texts = (description: string, more: JsonSchema = {}): JsonSchema => ({ type: 'array', items: { type: 'string', ...more }, description })
const objects = (description: string, properties: Record<string, JsonSchema>): JsonSchema => ({ type: 'array', items: { type: 'object', properties }, description })

const ARCHIVED = 'The project is archived'
const SWITCHED = 'The `X-Team-Id` sent is not the current team: another tab switched teams'
const NOT_IN_PLAN = 'The plan does not include dedicated clusters'
const PROVIDER = 'The payment provider could not be reached or refused it'
const NO_PAYMENTS = 'Payments are not set up on this server'

const projectName = text('Its name', { minLength: 1, maxLength: 100 })
const keyLimits = {
  actions: texts('What the key may do. A search-only key only searches', { enum: [...KEY_ACTIONS] }),
  collections: texts('The collections it may use. Empty is all of them'),
  allowed_origins: texts('The sites a search-only key may be used on, like https://example.com. Empty is any'),
  allowed_ips: texts('The IP addresses or CIDR ranges an admin or scoped key may be used from, like 203.0.113.0/24. Empty is any'),
  expires_at: { type: ['string', 'null'], format: 'date-time', description: 'When it stops working. Null is never' },
}
const events = texts('What the address gets. `audit.entry` when left out', { enum: [...WEBHOOK_EVENTS] })
const consensus = text('How writes are agreed on. `raft` is experimental', { enum: ['single-writer', 'raft'] })
const replicas = whole('Read replicas, or with Raft the voters beside the first: 2 or 4', { minimum: 0 })
const auditFilters = {
  actor: 'The id of a member, or `system`',
  action: 'An action like `api_key.rotated`, or `api_key.*` for a family',
  target: 'A type like `ApiKey`, or a type and id like `ApiKey:42`',
  from: 'The first moment, as a date or a date and time',
  to: 'The last moment, as a date or a date and time',
}

/** By method and path, as they are written in the document. */
export const controlOperations: Record<string, ControlOperation> = {
  'get /api/projects': { summary: 'List the team\'s projects', query: { archived: '`1` to list archived ones too' } },
  'post /api/projects': { limited: true, summary: 'Create a project', body: { name: projectName }, required: ['name'], success: 201, returns: 'The project', also: { 402: 'The plan holds no more projects' } },
  'patch /api/projects/{project}': { summary: 'Rename a project', body: { name: projectName }, required: ['name'], also: { 409: ARCHIVED } },
  'post /api/projects/{project}/archive': { limited: true, summary: 'Archive a project, which stops its keys' },
  'post /api/projects/{project}/restore': { limited: true, summary: 'Bring an archived project back', also: { 402: 'The plan holds no more projects' } },
  'delete /api/projects/{project}': { limited: true, summary: 'Delete an archived project and all it holds', body: { name: text('The project\'s name, to confirm') }, required: ['name'], also: { 409: 'The project is not archived yet' } },

  'get /api/projects/{project}/keys': { summary: 'List a project\'s keys, without the keys themselves' },
  'post /api/projects/{project}/keys': { limited: true, summary: 'Create a key', body: { name: text('Its name', { minLength: 1, maxLength: 100 }), type: text('What kind of key', { enum: [...KEY_TYPES] }), ...keyLimits }, required: ['name', 'type'], success: 201, returns: 'The key, shown this once', also: { 409: 'The project is archived or holds the most keys it can' } },
  'patch /api/projects/{project}/keys/{key}': { summary: 'Rename a key', body: { name: text('Its name', { minLength: 1, maxLength: 100 }), ...keyLimits }, also: { 409: 'The key is no longer in use, or the change needs a new key: what it may do, its collections, its limits and its end stay as they were made' } },
  'post /api/projects/{project}/keys/{key}/rotate': { limited: true, summary: 'Replace a key with a new one', body: { overlap_seconds: whole('How long the old key keeps working', { minimum: 0 }), ...keyLimits }, success: 201, returns: 'The new key, shown this once, and when the old one stops', also: { 409: 'The key is revoked, expired, suspended or already rotated, or the project is archived' } },
  'post /api/projects/{project}/keys/{key}/revoke': { summary: 'Stop a key for good' },

  'get /api/projects/{project}/pool': { summary: 'Where a project\'s search data is, and its quotas' },
  'post /api/projects/{project}/pool/sync': { limited: true, summary: 'Set up a project\'s place on the pool again', also: { 409: ARCHIVED } },
  'get /api/projects/{project}/collections': { summary: 'List collections', also: { 409: ARCHIVED } },
  'post /api/projects/{project}/collections': {
    limited: true,
    summary: 'Create a collection',
    body: {
      name: text('Its name: letters, digits, _ and -', { maxLength: 64 }),
      id: text('The field that holds a document\'s id', { default: 'id' }),
      fields: texts('The fields to search as text'),
      columns: objects('The fields to filter, sort and count by', { name: text('The field'), type: text('Its type', { enum: ['int', 'float', 'keyword', 'geo'] }) }),
      vectors: objects('The fields that hold vectors', { name: text('The field'), dims: whole('Its dimensions', { minimum: 2, maximum: 4096 }) }),
      stem: text('The language to stem in, like `en`, or `none`'),
      text: { type: 'object', properties: { stem: text('The same, as the engine\'s own API takes it') }, description: 'Text settings' },
    },
    required: ['name', 'fields'],
    success: 201,
    returns: 'The collection',
    also: { 402: 'The plan holds no more collections', 409: 'The project is archived, or the collection exists' },
  },
  'delete /api/projects/{project}/collections/{collection}': { limited: true, summary: 'Delete a collection and its documents', also: { 409: ARCHIVED } },
  'patch /api/projects/{project}/collections/{collection}': {
    limited: true,
    summary: 'Change a collection\'s text fields and columns, keeping its documents',
    body: {
      fields: texts('Every field to search as text'),
      columns: objects('Every field to filter, sort and count by', { name: text('The field'), type: text('Its type. A keyword column added here is searched as text too', { enum: ['int', 'float', 'keyword', 'geo'] }) }),
    },
    required: ['fields', 'columns'],
    returns: 'The fields and columns it has now',
    also: { 409: ARCHIVED },
  },
  'post /api/projects/{project}/collections/{collection}/copy': {
    limited: true,
    summary: 'Copy a collection with its rules and documents',
    body: { name: text('The name of the copy', { maxLength: 64 }), to_project: text('The id of another project of the team. The same project when left out') },
    required: ['name'],
    success: 202,
    returns: 'The copy is made, and its documents are on their way',
    also: { 402: 'The plan has no room for the copy', 409: 'A project is archived, or the collection exists' },
  },
  'delete /api/projects/{project}/collections/{collection}/documents': { limited: true, summary: 'Delete every document a filter matches', body: { filter: text('A filter in the Typesense API\'s words, like `price:<10`') }, required: ['filter'], also: { 409: ARCHIVED } },
  'get /api/projects/{project}/collections/{collection}/documents': { summary: 'List documents', query: { limit: 'How many, 1 to 100, 20 when left out', after: 'Where to carry on: `next` of the answer before' }, also: { 409: ARCHIVED } },
  'post /api/projects/{project}/collections/{collection}/documents': {
    limited: true,
    summary: 'Add or replace documents',
    body: { documents: { type: 'array', items: { type: 'object' }, description: 'The documents' }, document: { type: 'object', description: 'One document, in place of `documents`' } },
    returns: 'How many were stored',
    also: { 207: 'Some were stored and some were not; the body says which and why', 402: 'The plan holds no more documents', 409: ARCHIVED, 413: 'The documents are too large for one request' },
  },
  'get /api/projects/{project}/collections/{collection}/export': { limited: true, summary: 'Download every document, one JSON object per line', also: { 409: ARCHIVED } },
  'get /api/projects/{project}/collections/{collection}/documents/{doc}': { limited: true, summary: 'Fetch one document', also: { 409: ARCHIVED } },
  'delete /api/projects/{project}/collections/{collection}/documents/{doc}': { limited: true, summary: 'Delete one document', also: { 409: ARCHIVED } },
  'post /api/projects/{project}/collections/{collection}/search': {
    limited: true,
    summary: 'Search a collection, as the playground does',
    body: {
      q: text('The text to search for'),
      api: text('Which API\'s words `filter` and `sort` are in', { enum: ['native', 'typesense'] }),
      fields: texts('The fields to search'),
      filter: text('A filter, like `price < 95`'),
      sort: text('What to sort by, like `-price`'),
      facets: texts('The columns to count values of'),
      limit: whole('How many hits', { minimum: 1, maximum: 100, default: 20 }),
      offset: whole('How many to skip', { minimum: 0 }),
      typos: whole('Typos to allow', { minimum: 0, maximum: 2 }),
      vector: { type: 'object', description: 'A vector to search by: `field`, `values` and `k`' },
      hybrid: { type: 'object', description: 'The same, to search by text and vector together' },
    },
    also: { 402: 'The month\'s searches are used, or the spend cap is reached', 409: ARCHIVED },
  },
  'get /api/projects/{project}/collections/{collection}/synonyms': { summary: 'List synonyms', also: { 409: ARCHIVED } },
  'put /api/projects/{project}/collections/{collection}/synonyms/{rule}': { limited: true, summary: 'Create or replace a synonym', body: { synonyms: texts('The words'), root: text('The word the others are found for. Without it every word finds the others') }, required: ['synonyms'], also: { 409: ARCHIVED } },
  'delete /api/projects/{project}/collections/{collection}/synonyms/{rule}': { limited: true, summary: 'Delete a synonym', also: { 409: ARCHIVED } },
  'get /api/projects/{project}/collections/{collection}/curations': { summary: 'List curations', also: { 409: ARCHIVED } },
  'put /api/projects/{project}/collections/{collection}/curations/{rule}': {
    limited: true,
    summary: 'Pin or hide documents for a query',
    body: {
      query: text('The query'),
      match: text('Whether a search has to be the query, or contain it', { enum: ['exact', 'contains'] }),
      rule: { type: 'object', properties: { query: text('The query'), match: text('As above') }, description: 'Both, as the Typesense API takes them' },
      includes: objects('The documents to pin', { id: text('Its id'), position: whole('Its place, from 1', { minimum: 1 }) }),
      excludes: objects('The documents to hide', { id: text('Its id') }),
    },
    also: { 409: ARCHIVED },
  },
  'delete /api/projects/{project}/collections/{collection}/curations/{rule}': { limited: true, summary: 'Delete a curation', also: { 409: ARCHIVED } },
  'post /api/projects/{project}/collections/{collection}/rules': {
    limited: true,
    summary: 'Add many synonyms and curations at once, or none if one is wrong',
    body: {
      synonyms: objects('Synonym rules. One with an id you already have replaces it', { id: text('Its id'), root: text('The word the others are found for'), synonyms: texts('The words') }),
      curations: objects('Curation rules, in the same way', { id: text('Its id'), rule: { type: 'object', description: 'Its `query` and `match`' }, includes: { type: 'array', items: { type: 'object' }, description: 'The documents to pin' }, excludes: { type: 'array', items: { type: 'object' }, description: 'The documents to hide' } }),
    },
    returns: 'How many of each were stored',
    also: { 409: ARCHIVED },
  },
  'get /api/projects/{project}/aliases': { summary: 'List aliases' },
  'put /api/projects/{project}/aliases/{alias}': { limited: true, summary: 'Point an alias at a collection', body: { collection: text('The collection') }, required: ['collection'], also: { 409: 'The project is archived, or a collection has this name' } },
  'delete /api/projects/{project}/aliases/{alias}': { limited: true, summary: 'Delete an alias, not its collection', also: { 409: ARCHIVED } },
  'get /api/projects/{project}/presets': { summary: 'List search presets' },
  'put /api/projects/{project}/presets/{preset}': { limited: true, summary: 'Create or replace a preset', body: { value: { type: 'object', description: 'Search parameters of the Typesense API' } }, required: ['value'], also: { 409: ARCHIVED } },
  'delete /api/projects/{project}/presets/{preset}': { limited: true, summary: 'Delete a preset', also: { 409: ARCHIVED } },
  'get /api/projects/{project}/stopwords': { summary: 'List stopword sets' },
  'put /api/projects/{project}/stopwords/{set}': { limited: true, summary: 'Create or replace a stopword set', body: { stopwords: texts('The words searches leave out'), locale: text('Their language, like `en`') }, required: ['stopwords'], also: { 409: ARCHIVED } },
  'delete /api/projects/{project}/stopwords/{set}': { limited: true, summary: 'Delete a stopword set', also: { 409: ARCHIVED } },
  'get /api/projects/{project}/analytics': { summary: 'Searches a day, usage, and what widget and playground searches found', query: { days: 'How many days back, 30 when left out', collection: 'Only the widget and playground searches of this collection' } },

  'get /api/clusters': { summary: 'List the team\'s clusters', query: { deleted: '`1` to list deleted ones too' } },
  'post /api/clusters': {
    summary: 'Plan a cluster in your own cloud account',
    body: { name: text('Its name', { minLength: 1, maxLength: 100 }), provider: text('The cloud provider'), region: text('One of its regions'), size: text('The size of a node'), consensus, replicas, proxy_engine: text('The proxy in front of it', { enum: ['rpx', 'caddy'] }), version: text('The engine\'s version') },
    required: ['name', 'size', 'region'],
    success: 201,
    returns: 'The cluster',
    also: { 402: 'The plan does not include this cluster, or the spend cap is reached', 409: 'The team has the most clusters it can' },
  },
  'get /api/clusters/{cluster}': { summary: 'A cluster and its plan' },
  'post /api/clusters/{cluster}/resize': { summary: 'Plan another size', body: { size: text('The size of a node'), consensus, replicas }, also: { 402: NOT_IN_PLAN, 409: 'The cluster is deleted or changed meanwhile' } },
  'post /api/clusters/{cluster}/replace': { summary: 'Plan its machines anew, or another version', body: { version: text('The engine\'s version') }, also: { 402: NOT_IN_PLAN, 409: 'The cluster is deleted or changed meanwhile' } },
  'delete /api/clusters/{cluster}': { summary: 'Delete a cluster\'s plan', also: { 409: 'The cluster changed meanwhile' } },
  'get /api/clusters/{cluster}/status': { summary: 'A cluster\'s state' },
  'get /api/status/{cluster}': { limited: true, summary: 'A cluster\'s public state' },

  'get /api/demo/search': { limited: true, summary: 'Search the public demo', query: { q: 'The text to search for', category: 'Only this category', stem: '`none` to turn stemming off', typos: 'Typos to allow, 0 to 2' } },
  'get /api/health': { limited: true, summary: 'Whether SearchHQ works right now' },
  'get /api/health/history': { limited: true, summary: 'How the last 90 days went' },
  'get /api/health/incidents': { limited: true, summary: 'The incidents that are open and those of the last 90 days' },
  'get /api/openapi.json': { summary: 'This document' },

  'get /api/management-keys': { summary: 'List the keys that manage projects through this API' },
  'post /api/management-keys': { limited: true, summary: 'Create a management key', body: { name: text('Its name', { minLength: 1, maxLength: 100 }), access: text('`read` lists and exports, `write` also creates and changes, and `full` also deletes projects', { enum: [...KEY_ACCESSES] }), expires_at: keyLimits.expires_at }, required: ['name', 'access'], success: 201, returns: 'The key, shown this once', also: { 409: 'The team has as many as it can have' } },
  'delete /api/management-keys/{key}': { summary: 'Revoke a management key' },
  'get /api/billing': { summary: 'The plan, usage and what the period costs so far' },
  'post /api/billing/plan': { limited: true, summary: 'Change the plan', returns: 'The plan now and the next one, and `payUrl` when the change waits for a payment there', body: { plan: text('The id of the plan') }, required: ['plan'], also: { 402: 'The team has no subscription: start one with `/api/billing/checkout`', 409: 'The plan is not open yet, or the last payment failed', 502: PROVIDER, 503: NO_PAYMENTS } },
  'post /api/billing/checkout': { limited: true, summary: 'Buy a paid plan', returns: 'The `url` to pay on. The plan starts once it is paid', body: { plan: text('The id of a paid plan') }, required: ['plan'], also: { 409: 'The plan is not open yet, or the team has a subscription', 502: PROVIDER, 503: NO_PAYMENTS } },
  'post /api/billing/portal': { limited: true, summary: 'Open the page for the card, invoices and cancelling', returns: 'Its `url`, which works for a few minutes', also: { 409: 'The team has never bought a plan', 502: PROVIDER, 503: NO_PAYMENTS } },
  'patch /api/billing/spend-cap': { limited: true, summary: 'Set or remove the monthly spend cap', body: { spend_cap_cents: { type: ['integer', 'null'], minimum: 0, maximum: 100_000_000, description: 'The cap in cents. Null removes it' } }, required: ['spend_cap_cents'] },
  'patch /api/billing/email': { limited: true, summary: 'Set where notices about the bill go', body: { email: { type: ['string', 'null'], format: 'email', description: 'The address. Null is everyone who manages billing' } }, required: ['email'] },
  'patch /api/billing/details': { limited: true, summary: 'Set who invoices are made out to', body: { company_name: { type: ['string', 'null'], maxLength: 200, description: 'The company or person' }, company_address: { type: ['string', 'null'], maxLength: 500, description: 'The address, with a line break between its lines' }, tax_id: { type: ['string', 'null'], maxLength: 32, description: 'The VAT or other tax number' } }, required: ['company_name', 'company_address', 'tax_id'] },
  'get /api/billing/invoices': { summary: 'List invoices, newest first. The first is what this month costs so far', query: { before: 'A month like 2026-11: only invoices older than it' }, returns: 'The invoices, and in `more` whether there are older ones' },
  'get /api/billing/invoices/{invoice}': { summary: 'Read one closed invoice' },

  'get /api/team': { summary: 'The current team, your role and what you may do' },
  'get /api/team/settings': { summary: 'The team\'s settings' },
  'patch /api/team/settings': { limited: true, summary: 'Change the team\'s settings', body: { default_project: { type: ['string', 'null'], description: 'The id of the project the dashboard opens with' }, requires_two_factor: { type: 'boolean', description: 'Refuse every member who has not set up two-factor authentication, until they have' } } },

  'get /api/audit-log': { summary: 'List audit log entries, newest first', query: { ...auditFilters, before: 'Where to carry on: `next_before` of the answer before', limit: 'How many, 1 to 100, 50 when left out' } },
  'get /api/audit-log/export': { limited: true, summary: 'Download audit log entries as CSV', query: auditFilters },
  'get /api/audit-log/actors': { summary: 'Everyone who is in the audit log' },
  'get /api/audit-log/webhooks': { summary: 'List the webhooks' },
  'post /api/audit-log/webhooks': { limited: true, summary: 'Add a webhook for audit entries, limit warnings or invoices', body: { url: text('An https address', { format: 'uri' }), events }, required: ['url'], success: 201, returns: 'The webhook, with its signing secret shown this once', also: { 409: 'The team already sends to this address' } },
  'patch /api/audit-log/webhooks/{webhook}': { limited: true, summary: 'Choose what a webhook gets', body: { events: texts('What the address gets', { enum: [...WEBHOOK_EVENTS] }) }, required: ['events'] },
  'delete /api/audit-log/webhooks/{webhook}': { summary: 'Delete a webhook' },
  'post /api/audit-log/webhooks/{webhook}/rotate': { summary: 'Replace the signing secret. Everything is signed with both for a day' },
  'post /api/audit-log/webhooks/{webhook}/resume': { summary: 'Send again to an address that was stopped after failing' },
  'post /api/audit-log/webhooks/{webhook}/test': { limited: true, summary: 'Send a test', success: 202, returns: 'It is on its way' },
}

/** What a control plane operation takes and answers, to lay over what its route says. */
export function describeControl(method: string, path: string, open: boolean): Record<string, unknown> {
  const operation = controlOperations[`${method} ${path}`]
  if (!operation)
    return {}
  const names = [...path.matchAll(/\{(\w+)\}/g)].map(match => match[1]!)
  const answers: Record<string, string> = {
    [operation.success ?? 200]: operation.returns ?? 'Done',
    ...(open ? {} : { 401: 'Not signed in', 403: 'Your role in the team does not allow this' }),
    ...(names.length > 0 ? { 404: 'There is no such thing, or it belongs to another team' } : {}),
    ...(operation.query || operation.body ? { 422: 'A value is missing or wrong; the body says which' } : {}),
    ...(operation.limited ? { 429: 'Too many requests; `Retry-After` says when to try again' } : {}),
    ...(!open && method !== 'get' ? { 409: SWITCHED } : {}),
    ...operation.also,
  }
  return {
    summary: operation.summary,
    parameters: [
      ...names.map(name => ({ name, in: 'path', required: true, schema: { type: 'string' } })),
      ...Object.entries(operation.query ?? {}).map(([name, description]) => ({ name, in: 'query', required: false, description, schema: { type: 'string' } })),
    ],
    requestBody: operation.body
      ? { required: Boolean(operation.required), content: { 'application/json': { schema: { type: 'object', properties: operation.body, ...(operation.required ? { required: operation.required } : {}) } } } }
      : undefined,
    responses: Object.fromEntries(Object.entries(answers).map(([status, description]) => [status, { description }])),
  }
}
