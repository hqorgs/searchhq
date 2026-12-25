import { Buffer } from 'node:buffer'
import { createHash, createHmac } from 'node:crypto'
import { describe, expect, it } from 'bun:test'
import { scopedKey, scopedKeyProblem } from '../../resources/functions/scopedKey'

/** As a server signs one: the sample on the page about web components. */
function signed(searchKey: string, rules: string): string {
  const signature = createHmac('sha256', searchKey).update(rules).digest('base64')
  return Buffer.from(signature + searchKey.slice(0, 4) + rules).toString('base64')
}

describe('a scoped key made in the browser', () => {
  it('is the one a server would sign, whatever letters the filter has', async () => {
    const key = 'searchhq_pk_example'
    const id = createHash('sha256').update(key).digest('hex').slice(0, 12)
    expect(await scopedKey(key, { filter: 'customer_id:=42' })).toBe(signed(key, `{"key_id":"${id}","filter_by":"customer_id:=42"}`))
    expect(await scopedKey(key, { filter: 'city:=Århus 🌊', expiresAt: 1900000000 })).toBe(signed(key, `{"key_id":"${id}","filter_by":"city:=Århus 🌊","expires_at":1900000000}`))
  })

  it('is signed by a search-only key', () => {
    expect(scopedKeyProblem('searchhq_pk_example')).toBe('')
    expect(scopedKeyProblem('searchhq_sk_example')).toContain('searchhq_pk_')
    expect(scopedKeyProblem('')).not.toBe('')
  })
})
