import type { NativeSession } from '@stacksjs/stx/native/session'
import { isNativeScreen, keychainSession, nativeApi, NativeApiError, nativeCraft } from '@stacksjs/stx/native/session'

/** The signed-in person, kept in the Mac's Keychain. */
export interface Account extends NativeSession {
  email: string
}

export interface Overview {
  team: string
  checkedAt: string
  projects: number
  clusters: Array<{ id: string, name: string, region: string, size: string, hostname: string, status: string }>
  usage: {
    searches: number
    includedSearches: number
    limitPercent: number | null
    /** Null for a role that may not open Billing. */
    plan: string | null
    dedicatedHourlyCents: number | null
  }
  alerts: Array<{ id: string, severity: 'warning' | 'critical', subject: string, message: string }>
}

interface LoginAnswer {
  token?: string
  refresh_token?: string
  expires_in?: number
  user?: { email?: string }
  requires_two_factor?: boolean
  challenge_token?: string
}

export type SignIn = { done: true } | { done: false, challenge: string }

function serverUrl(): string {
  const configured = isNativeScreen() ? nativeCraft('SearchHQ').app?.url : ''
  return String(configured || 'https://searchhq.org').replace(/\/+$/, '')
}

const KEYCHAIN = { namespace: 'searchhq' }
const session = keychainSession<Account>(KEYCHAIN)

function accountFrom(answer: LoginAnswer & { access_token?: string }, email: string): Account | null {
  const token = answer.token ?? answer.access_token
  return token ? { token, refreshToken: answer.refresh_token, email: answer.user?.email ?? email } : null
}

/** Signing in and renewing a session, neither of which has a token to send yet. */
const publicApi = nativeApi({ baseUrl: serverUrl(), csrf: '/api/csrf-token' })

const api = nativeApi<Account>({
  baseUrl: serverUrl(),
  session,
  async refresh(current) {
    // A refresh token works once, and the window and the menu bar each hold a
    // copy: take the session the other one has renewed instead of spending it twice.
    const stored = await keychainSession<Account>(KEYCHAIN).get()
    if (stored && stored.token !== current?.token)
      return stored
    if (!current?.refreshToken)
      return null
    return accountFrom(await publicApi.post('/auth/refresh', { refresh_token: current.refreshToken }), current.email)
  },
})

/** Who is signed in, or null. */
export async function currentAccount(): Promise<Account | null> {
  return await session.get()
}

/** Hears of a sign-in or sign-out made in any window. */
export function onAccountChange(listener: (account: Account | null) => void): () => void {
  return session.onChange(listener)
}

async function store(answer: LoginAnswer, email: string): Promise<SignIn> {
  if (answer.requires_two_factor && answer.challenge_token)
    return { done: false, challenge: answer.challenge_token }
  const account = accountFrom(answer, email)
  if (!account)
    throw new Error('SearchHQ did not return a session. Try again.')
  await session.set(account)
  return { done: true }
}

/** The first step of signing in. An account with two-factor needs `confirmSignIn` next. */
export async function signIn(email: string, password: string): Promise<SignIn> {
  return await store(await publicApi.post<LoginAnswer>('/login', { email: email.trim(), password }), email.trim())
}

/** The second step: the code from the authenticator app, or a recovery code. */
export async function confirmSignIn(challenge: string, code: string, email: string): Promise<SignIn> {
  return await store(await publicApi.post<LoginAnswer>('/verify-two-factor-login', { challenge_token: challenge, code: code.trim() }), email.trim())
}

/** End the session on the server and forget it here, which works offline too. */
export async function signOut(): Promise<void> {
  try {
    await api.post('/logout', {})
  }
  catch {
    // The server could not be told. The Keychain entry goes either way.
  }
  await session.clear()
}

export async function loadOverview(): Promise<Overview> {
  return (await api.get<{ data: Overview }>('/api/desktop/overview')).data
}

/** Open a SearchHQ page in the browser. */
export function openPage(path: string): void {
  void nativeCraft('SearchHQ').linking?.openURL(`${serverUrl()}${path}`)
}

/** Whether a failed load means the person must sign in again. */
export function isSignedOut(error: unknown): boolean {
  return error instanceof NativeApiError && error.status === 401
}

/** What went wrong, in words for the person. */
export function problem(error: unknown): string {
  if (!(error instanceof NativeApiError))
    return error instanceof Error ? error.message : 'Something went wrong. Try again.'
  if (error.kind === 'network')
    return 'SearchHQ cannot be reached. Check your connection.'
  if (error.status === 429)
    return 'Too many attempts. Wait a minute and try again.'
  const said = (error.body as { message?: unknown, error?: unknown } | undefined)
  const message = said?.message ?? said?.error
  return error.status < 500 && typeof message === 'string' && message ? message : `SearchHQ answered with an error (${error.status}).`
}
