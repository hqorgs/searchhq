/**
 * A scoped search key: a search-only key with rules signed into it, which the
 * engine applies to every search made with it. Computed where it is asked for,
 * so the key that signs it goes nowhere. The page about web components
 * (resources/data/docs.ts) has the same on a server.
 */
export interface ScopedRules { filter: string, expiresAt?: number }

const base64 = (bytes: Uint8Array): string => btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''))

/** Why a key cannot sign one, or empty. */
export function scopedKeyProblem(searchKey: string): string {
  if (!searchKey)
    return 'Paste the search-only key that signs it.'
  return searchKey.startsWith('searchhq_pk_') ? '' : 'Use a search-only key, which starts with searchhq_pk_. A scoped key can do no more than the key that signs it.'
}

export async function scopedKey(searchKey: string, { filter, expiresAt }: ScopedRules): Promise<string> {
  const encoder = new TextEncoder()
  const rules = JSON.stringify({ filter_by: filter, ...(expiresAt && { expires_at: expiresAt }) })
  const key = await crypto.subtle.importKey('raw', encoder.encode(searchKey), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const signature = base64(new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(rules))))
  return base64(encoder.encode(`${signature}${searchKey.slice(0, 4)}${rules}`))
}
