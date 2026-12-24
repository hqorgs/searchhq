import { describe, expect, it } from 'bun:test'
import { engineError } from '../../app/Support/zigSearchPool'

describe('engine errors as callers see them', () => {
  it('turns a refused engine key into a 502, never a 401 or 403', () => {
    for (const status of [401, 403]) {
      const error = engineError(status, 'invalid api key: zs_abc')
      expect(error.status).toBe(502)
      expect(error.message).not.toContain('zs_')
    }
  })

  it('says a full plan is a limit, though the engine answers it with a 403 as well', () => {
    expect(engineError(403, 'The namespace is at its limit.', 'quota_exceeded').status).toBe(402)
  })

  it('keeps meaningful client errors and maps engine failures to 502', () => {
    expect(engineError(404, 'no such collection').status).toBe(404)
    expect(engineError(429, 'slow down').status).toBe(429)
    expect(engineError(500, 'boom').status).toBe(502)
    expect(engineError(503, 'busy').status).toBe(502)
  })
})
