import { describe, expect, it } from 'bun:test'
import { isoTime } from '../../app/Support/time'
import { day, moment, parseTime } from '../../resources/functions/time'

describe('stored times', () => {
  const instant = '2026-12-25T04:15:48.000Z'

  it('reads a time without a zone as UTC, whatever the machine is set to', () => {
    for (const stored of ['2026-12-25T04:15:48.000', '2026-12-25 04:15:48', instant, new Date(instant)])
      expect(isoTime(stored)).toBe(instant)
    for (const sent of ['2026-12-25T04:15:48.000', '2026-12-25 04:15:48', instant])
      expect(parseTime(sent)?.toISOString()).toBe(instant)
    expect(parseTime('2026-12-25T06:15:48+02:00')?.toISOString()).toBe(instant)
  })

  it('answers nothing for no time, and a dash on the page', () => {
    expect(isoTime(null)).toBeNull()
    expect(parseTime('soon')).toBeNull()
    expect(day(null)).toBe('-')
    expect(moment('')).toBe('-')
  })
})
