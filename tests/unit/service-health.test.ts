import { describe, expect, it } from 'bun:test'
import { describeHealth } from '../../resources/components/ServiceHealth'

const states = (body: unknown) => {
  const health = describeHealth(body)
  return [health.overall, ...health.services.map(service => service.state)]
}

describe('what the status page says', () => {
  it('follows each check', () => {
    expect(states({ status: 'operational', checks: { database: 'ok', search: 'ok' } })).toEqual(['operational', 'operational', 'operational'])
    expect(states({ status: 'degraded', checks: { database: 'ok', search: 'not_configured' } })).toEqual(['degraded', 'operational', 'down'])
    expect(states({ status: 'down', checks: { database: 'unreachable', search: 'ok' } })).toEqual(['down', 'down', 'operational'])
  })

  it('never calls an unreadable answer operational', () => {
    for (const body of [null, 'nope', {}, { status: 'fine' }, { status: 'constructor', checks: {} }])
      expect(states(body)).toEqual(['unknown', 'unknown', 'unknown'])
  })
})
