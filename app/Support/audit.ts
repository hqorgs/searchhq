/**
 * The team's audit log is the framework's activity feed: `activities` rows
 * carrying the team's id. Model writes file themselves (`useActivityLog` on
 * Project); the framework files changes to members, invitations and
 * ownership. API keys are not a model, so their events are filed here.
 *
 * Rows carry a key's display hint, never the key, its hash or its prefix
 * beyond that hint.
 */

import type { ApiKeyRecord } from '@stacksjs/auth'
import { logActivity } from '@stacksjs/orm'
import { keyType } from './apiKeys'

type KeyEvent = 'created' | 'updated' | 'rotated' | 'revoked'

const KEY_DESCRIPTIONS: Record<KeyEvent, string> = {
  created: 'Created an API key; the key was shown once',
  updated: 'Changed an API key',
  rotated: 'Rotated an API key',
  revoked: 'Revoked an API key',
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
