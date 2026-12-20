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

import type { ApiKeyRecord } from '@stacksjs/auth'
import { logActivity } from '@stacksjs/orm'
import { keyType } from './apiKeys'

type KeyEvent = 'created' | 'updated' | 'rotated' | 'revoked'
type ClusterEvent = 'created' | 'resized' | 'replaced' | 'destroyed'
type BillingEvent = 'plan_changed' | 'spend_cap_updated'

const KEY_DESCRIPTIONS: Record<KeyEvent, string> = {
  created: 'Created an API key; the key was shown once',
  updated: 'Changed an API key',
  rotated: 'Rotated an API key',
  revoked: 'Revoked an API key',
}

const CLUSTER_DESCRIPTIONS: Record<ClusterEvent, string> = {
  created: 'Provisioned a dedicated zig-search cluster',
  resized: 'Resized a dedicated zig-search cluster',
  replaced: 'Triggered a blue/green replacement on a dedicated cluster',
  destroyed: 'Destroyed a dedicated zig-search cluster',
}

const BILLING_DESCRIPTIONS: Record<BillingEvent, string> = {
  plan_changed: 'Changed the team subscription plan tier',
  spend_cap_updated: 'Updated the team monthly spend cap',
}

/** File a key's lifecycle event in its team's log. */
export async function auditKey(
  event: KeyEvent,
  project: { id: unknown, uuid: unknown, team_id?: unknown, teamId?: unknown },
  key: Pick<ApiKeyRecord, 'id' | 'uuid' | 'name' | 'kind' | 'hint' | 'scopes'>,
  extra: { properties?: Record<string, unknown>, changes?: Record<string, { from: unknown, to: unknown }> } = {},
): Promise<void> {
  await logActivity({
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
  project: { id: unknown, uuid: unknown, slug?: unknown, team_id?: unknown, teamId?: unknown },
  key: Pick<ApiKeyRecord, 'id' | 'uuid' | 'hint'>,
  sync: { id: string, deploymentId: string | null, commitSha: string | null },
): Promise<void> {
  await logActivity({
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
    type: `billing.${event}`,
    description: BILLING_DESCRIPTIONS[event],
    subject: { type: 'TeamBilling', id: Number(billing.id) },
    teamId,
    properties: extra.properties ?? null,
    changes: extra.changes ?? null,
  })
}
