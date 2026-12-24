/**
 * Every request the dashboard's team pages and the team switcher send, as
 * plain data, and the one function that sends them.
 *
 * The method, path and body of each is written once here, so the tests read
 * the same definitions the browser runs. Nothing here decides who may do
 * what: the routes check every request, and the pages only hide controls a
 * role lacks.
 *
 * SearchHQ's own endpoints are routes/api.ts (`/api/team`,
 * `/api/team/settings`). The rest are the framework's teams routes in
 * defaults/routes/dashboard.ts (`/api/teams/{id}` and below).
 */

import { withCsrfHeader } from '@stacksjs/browser/composables/csrf'

export type SettingsMethod = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'

export interface SettingsRequest {
  method: SettingsMethod
  path: string
  body?: Record<string, unknown>
}

export interface SettingsResponse {
  status: number
  data: any
}

/** An id in a path segment. */
function segment(value: number | string): string {
  return encodeURIComponent(String(value))
}

export const settingsApi = {
  /** The current team, the member's role and permissions, and every team they are in. */
  teamContext: (): SettingsRequest => ({ method: 'GET', path: '/api/team' }),
  /** Name, default project and the projects it can be chosen from. */
  teamSettings: (): SettingsRequest => ({ method: 'GET', path: '/api/team/settings' }),
  updateTeamSettings: (changes: { default_project?: string | null }): SettingsRequest => ({ method: 'PATCH', path: '/api/team/settings', body: { ...changes } }),
  renameTeam: (teamId: number, name: string): SettingsRequest => ({ method: 'PATCH', path: `/api/teams/${segment(teamId)}`, body: { name } }),
  teamPeople: (teamId: number): SettingsRequest => ({ method: 'GET', path: `/api/teams/${segment(teamId)}/people` }),
  leaveTeam: (teamId: number): SettingsRequest => ({ method: 'POST', path: `/api/teams/${segment(teamId)}/leave`, body: {} }),
  /** Make another active member the owner. The owner confirms with their password. */
  transferOwnership: (teamId: number, userId: number, password: string): SettingsRequest => ({ method: 'POST', path: `/api/teams/${segment(teamId)}/transfer-ownership`, body: { user_id: userId, password } }),
  switchTeam: (teamId: number): SettingsRequest => ({ method: 'POST', path: `/api/teams/${segment(teamId)}/switch`, body: {} }),

  /** Sign this browser out (the session making the request). */
  signOut: (): SettingsRequest => ({ method: 'POST', path: '/logout', body: {} }),
}

// The team this page shows, from its last `teamContext` answer.
let pageTeamId: number | null = null
// The page, its sidebar, top bar and team switcher all ask who is signed in as
// the page opens: while one of them waits, the others share its answer.
let askingTeam: Promise<SettingsResponse> | null = null

/**
 * Send a request with the session cookie. A write also carries the CSRF header
 * and the team this page shows, so the API can refuse it when another tab has
 * switched teams since (`requireTeamId`).
 * A 401 calls `onUnauthorized` (the pages send the person to sign in); a
 * network failure answers status 0 with a message to show.
 */
export async function sendSettingsRequest(request: SettingsRequest, options: { onUnauthorized?: () => void } = {}): Promise<SettingsResponse> {
  let answer: Promise<SettingsResponse>
  if (request.path === settingsApi.teamContext().path)
    answer = askingTeam ??= deliver(request).finally(() => askingTeam = null)
  else
    answer = deliver(request)
  const response = await answer
  if (response.status === 401)
    options.onUnauthorized?.()
  return response
}

async function deliver(request: SettingsRequest): Promise<SettingsResponse> {
  try {
    const res = await fetch(request.path, {
      method: request.method,
      credentials: 'same-origin',
      headers: request.method === 'GET'
        ? { Accept: 'application/json' }
        : withCsrfHeader({ 'Content-Type': 'application/json', 'Accept': 'application/json', ...(pageTeamId !== null && { 'X-Team-Id': String(pageTeamId) }) }),
      body: request.body === undefined ? undefined : JSON.stringify(request.body),
    })
    const data = await res.json().catch(() => ({}))
    if (request.path === settingsApi.teamContext().path && res.ok)
      pageTeamId = Number(data?.data?.team?.id) || null
    return { status: res.status, data }
  }
  catch {
    return { status: 0, data: { message: 'Network error. Please check your connection and try again.' } }
  }
}

/** How a signed-out visitor to `route` gets to sign in and back: `go` is the page's `navigate`. */
export function toLogin(route: { fullPath: string }, go: (href: string) => void): () => void {
  return () => go(`/login?next=${encodeURIComponent(route.fullPath)}`)
}

/** A page's way to call the API: a path, a method and a body. A signed-out answer goes to sign-in. */
export function apiCaller(onUnauthorized: () => void) {
  return (path: string, method: SettingsMethod = 'GET', body?: Record<string, unknown>): Promise<SettingsResponse> =>
    sendSettingsRequest({ method, path, body }, { onUnauthorized })
}

/**
 * The reason a refusal gives, or `fallback`. A field's own message says more
 * than "Validation failed", and where an answer has both `message` and
 * `error`, `error` only names the status ("Unprocessable Entity").
 */
export function responseMessage(data: any, fallback: string): string {
  const field = Object.values(data?.errors ?? {}).flat().find(message => typeof message === 'string' && message)
  return String(field || data?.message || data?.error || fallback)
}

/** The first message for one field of a 422 (`{ errors: { field: [message] } }`). */
export function fieldError(data: any, field: string): string {
  const messages = data?.errors?.[field]
  return Array.isArray(messages) && messages.length > 0 ? String(messages[0]) : ''
}

const ROLE_LABELS: Record<string, string> = {
  owner: 'Owner',
  admin: 'Admin',
  billing: 'Billing',
  member: 'Member',
  viewer: 'Viewer',
}

export function roleLabel(role: string | null | undefined): string {
  const key = String(role ?? '')
  return ROLE_LABELS[key] ?? (key ? key[0]!.toUpperCase() + key.slice(1) : '')
}
