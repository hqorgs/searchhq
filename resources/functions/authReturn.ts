/**
 * Resolve and forward safe same-origin return paths (`?redirect=` or `?next=`)
 * across sign-in, sign-up, and social OAuth redirects so `buddy hq:connect`
 * and protected dashboard pages land back where the visitor started.
 */
export function safeReturnPath(raw: unknown): string {
  const value = typeof raw === 'string' ? raw.trim() : ''
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\'))
    return ''
  return value
}

export function requestedAuthReturn(query: Record<string, unknown> | undefined | null): string {
  if (!query || typeof query !== 'object')
    return ''
  return safeReturnPath(query.redirect ?? query.next)
}

export function socialSignInHref(provider: string, returnTo: string): string {
  const base = `/auth/${encodeURIComponent(provider)}`
  return returnTo ? `${base}?redirect=${encodeURIComponent(returnTo)}` : base
}
