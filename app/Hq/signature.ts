import { createHmac, timingSafeEqual } from 'node:crypto'

/**
 * The HQ webhook signature (`X-HQ-Signature-256`): an HMAC-SHA256, in hex, of
 * `<timestamp>.<raw body>` under a secret both sides share, sent with the
 * timestamp in `X-HQ-Timestamp` (Unix seconds). A request is accepted only
 * within `toleranceSeconds` of now, so a captured one cannot be replayed
 * later. Within that window a receiver that must not act twice also keeps the
 * signatures it has seen (`seen`).
 *
 * Nothing routes to this yet: it is for InfraHQ federation, which must call
 * it on the raw body before reading any field of it.
 */

export const SIGNATURE_HEADER = 'X-HQ-Signature-256'
export const TIMESTAMP_HEADER = 'X-HQ-Timestamp'

const HEX_SHA256 = /^[0-9a-f]{64}$/

export interface VerifyOptions {
  /** How far the timestamp may be from now, either way. Default 300. */
  toleranceSeconds?: number
  /** Now, in Unix seconds. */
  nowSec?: number
  /**
   * Records a signature and answers whether it was new. When given, a
   * signature seen before is refused, which closes the replay window too.
   */
  seen?: (signature: string, expiresAtSec: number) => boolean
}

/** The hex signature for a body sent at `timestamp`. */
export function signHqWebhook(rawBody: string, timestamp: number, secret: string): string {
  return createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex')
}

/** Whether a webhook's signature and timestamp are valid. Never throws on bad input. */
export function verifyHqWebhook(rawBody: string, timestampHeader: string | null, signatureHeader: string | null, secret: string, options: VerifyOptions = {}): boolean {
  if (!secret || !timestampHeader || !signatureHeader)
    return false
  if (!/^\d{1,12}$/.test(timestampHeader.trim()))
    return false
  const ts = Number(timestampHeader.trim())
  const tolerance = options.toleranceSeconds ?? 300
  const now = options.nowSec ?? Math.floor(Date.now() / 1000)
  if (Math.abs(now - ts) > tolerance)
    return false

  const provided = signatureHeader.replace(/^sha256=/i, '').trim().toLowerCase()
  // Hex only, so both buffers are 32 bytes and timingSafeEqual cannot throw.
  if (!HEX_SHA256.test(provided))
    return false
  const expected = Buffer.from(signHqWebhook(rawBody, ts, secret), 'hex')
  if (!timingSafeEqual(Buffer.from(provided, 'hex'), expected))
    return false

  return options.seen ? options.seen(provided, ts + tolerance) : true
}
