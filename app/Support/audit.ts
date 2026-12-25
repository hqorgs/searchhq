/**
 * The team's audit log is the framework's activity feed: `activities` rows
 * carrying the team's id. Model writes file themselves (`useActivityLog` on
 * Project); the framework files changes to members, invitations and
 * ownership. API keys, dedicated clusters and billing mutations file their
 * events here.
 *
 * Rows carry a key's display hint, never the key, its hash or its prefix
 * beyond that hint.
 */

import type { ProjectRef } from './rows'
import type { ApiKeyRecord } from '@stacksjs/auth'
import { logActivity } from '@stacksjs/orm'
import { keyType } from './apiKeys'
import { keyCauser } from './managementKeys'

type KeyEvent = 'created' | 'updated' | 'rotated' | 'revoked'
type ClusterEvent = 'created' | 'resized' | 'replaced' | 'destroyed'
type BillingEvent = 'checkout_started' | 'plan_changed' | 'spend_cap_updated' | 'billing_email_updated' | 'details_updated'
type SearchEvent = 'collection.created' | 'collection.deleted' | 'collection.exported' | 'document.deleted'
  | 'synonym.saved' | 'synonym.deleted' | 'curation.saved' | 'curation.deleted'
  | 'collection.changed' | 'collection.copied' | 'documents.deleted' | 'rules.imported'
  | 'alias.saved' | 'alias.deleted' | 'preset.saved' | 'preset.deleted' | 'stopwords.saved' | 'stopwords.deleted'

const KEY_DESCRIPTIONS: Record<KeyEvent, string> = {
  created: 'Created an API key; the key was shown once',
  updated: 'Changed an API key',
  rotated: 'Rotated an API key',
  revoked: 'Revoked an API key',
}

const CLUSTER_DESCRIPTIONS: Record<ClusterEvent, string> = {
  created: 'Planned a dedicated cluster',
  resized: 'Changed the size of a dedicated cluster',
  replaced: 'Planned the replacement of a dedicated cluster',
  destroyed: 'Deleted a dedicated cluster',
}

const BILLING_DESCRIPTIONS: Record<BillingEvent, string> = {
  checkout_started: 'Went to checkout for a paid plan',
  plan_changed: 'Changed the team subscription plan tier',
  spend_cap_updated: 'Updated the team monthly spend cap',
  billing_email_updated: 'Changed where billing notices are sent',
  details_updated: 'Changed who invoices are made out to',
}

const SEARCH_DESCRIPTIONS: Record<SearchEvent, string> = {
  'collection.created': 'Created a collection',
  'collection.deleted': 'Deleted a collection and its documents',
  'collection.exported': 'Downloaded every document of a collection',
  'document.deleted': 'Deleted a document',
  'synonym.saved': 'Saved a synonym rule',
  'synonym.deleted': 'Deleted a synonym rule',
  'curation.saved': 'Saved a curation rule',
  'curation.deleted': 'Deleted a curation rule',
  'collection.changed': 'Changed the fields of a collection',
  'collection.copied': 'Copied a collection',
  'documents.deleted': 'Deleted the documents a filter matched',
  'rules.imported': 'Imported synonym and curation rules',
  'alias.saved': 'Pointed an alias at a collection',
  'alias.deleted': 'Deleted an alias',
  'preset.saved': 'Saved a search preset',
  'preset.deleted': 'Deleted a search preset',
  'stopwords.saved': 'Saved a stopword set',
  'stopwords.deleted': 'Deleted a stopword set',
}

/**
 * File what somebody did in the dashboard to a project's search data. Requests
 * customers send the engine themselves are not seen here. Names only, never
 * what a document holds.
 */
export async function auditSearch(event: SearchEvent, project: ProjectRef, collection: string | null, properties: Record<string, unknown> = {}): Promise<void> {
  await logActivity({
    causer: keyCauser(),
    type: event,
    description: SEARCH_DESCRIPTIONS[event],
    subject: { type: 'Project', id: Number(project.id) },
    teamId: Number(project.team_id ?? project.teamId),
    properties: { project: project.uuid, slug: project.slug ?? null, ...(collection !== null && { collection }), ...properties },
    changes: null,
  })
}

/** File a key's lifecycle event in its team's log. */
export async function auditKey(
  event: KeyEvent,
  project: ProjectRef,
  key: Pick<ApiKeyRecord, 'id' | 'uuid' | 'name' | 'kind' | 'hint' | 'scopes'>,
  extra: { properties?: Record<string, unknown>, changes?: Record<string, { from: unknown, to: unknown }> } = {},
): Promise<void> {
  await logActivity({
    causer: keyCauser(),
    type: `api_key.${event}`,
    description: KEY_DESCRIPTIONS[event],
    subject: { type: 'ApiKey', id: Number(key.id) },
    teamId: Number(project.team_id ?? project.teamId),
    properties: { key: key.uuid, name: key.name, type: keyType(key), hint: key.hint, project: project.uuid, ...extra.properties },
    changes: extra.changes ?? null,
  })
}

/** File a dedicated cluster lifecycle event in its team's audit log. */
export async function auditCluster(
  event: ClusterEvent,
  teamId: number,
  cluster: { id: unknown, uuid?: unknown, slug?: unknown, name?: unknown, region?: unknown, size?: unknown },
  extra: { properties?: Record<string, unknown>, changes?: Record<string, { from: unknown, to: unknown }> } = {},
): Promise<void> {
  await logActivity({
    causer: keyCauser(),
    type: `cluster.${event}`,
    description: CLUSTER_DESCRIPTIONS[event],
    subject: { type: 'Cluster', id: Number(cluster.id) },
    teamId,
    properties: {
      cluster: cluster.uuid ?? null,
      slug: cluster.slug ?? null,
      name: cluster.name ?? null,
      region: cluster.region ?? null,
      size: cluster.size ?? null,
      ...extra.properties,
    },
    changes: extra.changes ?? null,
  })
}

/**
 * File a post-deploy index sync in its project's team log. The key that
 * reported it is named by its hint only.
 */
export async function auditIndexSync(
  project: ProjectRef,
  key: Pick<ApiKeyRecord, 'id' | 'uuid' | 'hint'>,
  sync: { id: string, deploymentId: string | null, commitSha: string | null },
): Promise<void> {
  await logActivity({
    causer: keyCauser(),
    type: 'project.index_synced',
    description: 'A deploy reported an index sync',
    subject: { type: 'Project', id: Number(project.id) },
    teamId: Number(project.team_id ?? project.teamId),
    properties: { sync: sync.id, project: project.uuid, slug: project.slug ?? null, deployment: sync.deploymentId, commit: sync.commitSha, key: key.uuid, hint: key.hint },
    changes: null,
  })
}

/** File a billing plan or spend-cap change in its team's audit log. */
export async function auditBilling(
  event: BillingEvent,
  teamId: number,
  billing: { id: unknown },
  extra: { properties?: Record<string, unknown>, changes?: Record<string, { from: unknown, to: unknown }> } = {},
): Promise<void> {
  await logActivity({
    causer: keyCauser(),
    type: `billing.${event}`,
    description: BILLING_DESCRIPTIONS[event],
    subject: { type: 'TeamBilling', id: Number(billing.id) },
    teamId,
    properties: extra.properties ?? null,
    changes: extra.changes ?? null,
  })
}
