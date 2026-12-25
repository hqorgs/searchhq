import { describe, expect, it } from 'bun:test'
import { usageForecast } from '../../resources/functions/usageForecast'

const START = '2026-12-01T00:00:00.000Z'
const END = '2026-12-31T00:00:00.000Z'
const on = (day: string) => new Date(`2026-12-${day}T00:00:00Z`)

describe('where the searches of a month are heading', () => {
  it('carries the pace so far to the end of the period', () => {
    expect(usageForecast(10_000, 50_000, START, END, on('11'))).toEqual({ total: 30_000, passes: null })
  })

  it('names the day the included searches run out', () => {
    expect(usageForecast(25_000, 50_000, START, END, on('11'))).toEqual({ total: 75_000, passes: on('21') })
  })

  it('has no such day on a plan without a limit', () => {
    expect(usageForecast(25_000, 0, START, END, on('11'))).toEqual({ total: 75_000, passes: null })
  })

  it('says nothing when it cannot know, or when there is nothing left to say', () => {
    expect(usageForecast(5_000, 50_000, START, END, on('03'))).toBeNull()
    expect(usageForecast(0, 50_000, START, END, on('11'))).toBeNull()
    expect(usageForecast(50_000, 50_000, START, END, on('11'))).toBeNull()
    expect(usageForecast(5_000, 50_000, START, END, on('31'))).toBeNull()
  })
})
