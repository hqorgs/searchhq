import { describe, expect, it } from 'bun:test'
import { isoTime } from '../../app/Support/time'
import { dateField, day, dayEdge, moment, parseTime, timeZone } from '../../resources/functions/time'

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

  it('turns a date field into the edges of that day where the reader is', () => {
    const [start, end] = [new Date(dayEdge('2026-12-24', 'start')), new Date(dayEdge('2026-12-24', 'end'))]
    expect([start, end].map(dateField)).toEqual(['2026-12-24', '2026-12-24'])
    expect([start.getHours(), end.getHours(), end.getMilliseconds()]).toEqual([0, 23, 999])
    expect(dayEdge('', 'start')).toBe('')
    expect(dayEdge('2026-13-40', 'end')).toBe('')
    expect(timeZone()).not.toBe('')
  })
})
