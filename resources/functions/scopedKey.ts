/**
 * A scoped search key: a search-only key with rules signed into it, which the
 * engine applies to every search made with it. Computed where it is asked for,
 * so the key that signs it goes nowhere. The page about web components
 * (resources/data/docs.ts) has the same on a server.
 */
export interface ScopedRules { filter: string, expiresAt?: number }

/** The engine's name for a key, by which it finds the one that signed at once: the start of its hash. */
async function keyId(key: Uint8Array<ArrayBuffer>): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', key))
  return Array.from(hash.subarray(0, 6), byte => byte.toString(16).padStart(2, '0')).join('')
}

const base64 = (bytes: Uint8Array): string => btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''))

/** Why a key cannot sign one, or empty. */
export function scopedKeyProblem(searchKey: string): string {
  if (!searchKey)
    return 'Paste the search-only key that signs it.'
  return searchKey.startsWith('searchhq_pk_') ? '' : 'Use a search-only key, which starts with searchhq_pk_. A scoped key can do no more than the key that signs it.'
}

export async function scopedKey(searchKey: string, { filter, expiresAt }: ScopedRules): Promise<string> {
  const encoder = new TextEncoder()
  const parent = encoder.encode(searchKey)
  const rules = JSON.stringify({ key_id: await keyId(parent), filter_by: filter, ...(expiresAt && { expires_at: expiresAt }) })
  const key = await crypto.subtle.importKey('raw', parent, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const signature = base64(new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(rules))))
  return base64(encoder.encode(`${signature}${searchKey.slice(0, 4)}${rules}`))
}
