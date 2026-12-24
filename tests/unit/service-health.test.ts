import { describe, expect, it } from 'bun:test'
import { barPart, describeHealth, describeHistory, uptimeOf } from '../../resources/components/ServiceHealth'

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

describe('the history the status page draws', () => {
  const day = (passed: number, failed = 0, missed = 0) => ({ day: '2026-12-20', passed, failed, missed })

  it('says 100% only when every check that was due passed', () => {
    expect(uptimeOf([day(1440)])).toBe('100%')
    expect(uptimeOf([day(1_000_000, 1)])).toBe('99.99%')
    expect(uptimeOf([day(720, 0, 720)])).toBe('50%')
    expect(uptimeOf([])).toBe('No checks yet')
  })

  it('shows one bad minute, and lists the day', () => {
    expect(barPart(day(1439, 1), 'failed')).toStartWith('max(3px')
    expect(barPart(day(1440), 'failed')).toBe('0')
    const [accounts] = describeHistory({ data: { database: [day(1440), day(1439, 1)], search: [] } })
    expect(accounts!.troubled).toEqual([day(1439, 1)])
  })

  it('draws nothing from an answer it cannot read', () => {
    for (const body of [null, {}, { data: {} }, { data: { database: 'nope' } }])
      expect(describeHistory(body)).toEqual([])
  })
})
