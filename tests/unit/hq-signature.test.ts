import { describe, expect, it } from 'bun:test'
import { signHqWebhook, verifyHqWebhook } from '../../app/Hq/signature'

const secret = 'whsec_test_secret'
const body = '{"projectSlug":"shop"}'
const now = 1_800_000_000

describe('HQ webhook signature', () => {
  it('accepts a fresh, correctly signed body', () => {
    const sig = signHqWebhook(body, now, secret)
    expect(verifyHqWebhook(body, String(now), sig, secret, { nowSec: now })).toBe(true)
    expect(verifyHqWebhook(body, String(now), `sha256=${sig.toUpperCase()}`, secret, { nowSec: now })).toBe(true)
  })

  it('refuses a changed body, a wrong secret, or no secret at all', () => {
    const sig = signHqWebhook(body, now, secret)
    expect(verifyHqWebhook(`${body} `, String(now), sig, secret, { nowSec: now })).toBe(false)
    expect(verifyHqWebhook(body, String(now), sig, 'other', { nowSec: now })).toBe(false)
    expect(verifyHqWebhook(body, String(now), sig, '', { nowSec: now })).toBe(false)
  })

  it('refuses a timestamp outside the window', () => {
    const old = now - 301
    expect(verifyHqWebhook(body, String(old), signHqWebhook(body, old, secret), secret, { nowSec: now })).toBe(false)
    expect(verifyHqWebhook(body, 'soon', signHqWebhook(body, now, secret), secret, { nowSec: now })).toBe(false)
    expect(verifyHqWebhook(body, null, signHqWebhook(body, now, secret), secret, { nowSec: now })).toBe(false)
  })

  it('answers false rather than throwing on malformed signatures', () => {
    // Same character count as a hex digest, but multibyte: a byte-length
    // mismatch made timingSafeEqual throw before.
    const multibyte = 'é'.repeat(64)
    expect(verifyHqWebhook(body, String(now), multibyte, secret, { nowSec: now })).toBe(false)
    expect(verifyHqWebhook(body, String(now), 'abc', secret, { nowSec: now })).toBe(false)
    expect(verifyHqWebhook(body, String(now), null, secret, { nowSec: now })).toBe(false)
  })

  it('refuses a replay when the caller records signatures', () => {
    const seen = new Set<string>()
    const record = (signature: string) => !seen.has(signature) && Boolean(seen.add(signature))
    const sig = signHqWebhook(body, now, secret)
    expect(verifyHqWebhook(body, String(now), sig, secret, { nowSec: now, seen: record })).toBe(true)
    expect(verifyHqWebhook(body, String(now), sig, secret, { nowSec: now, seen: record })).toBe(false)
  })
})
