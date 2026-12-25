export interface UsageForecast {
  /** Searches by the end of the period, if the rest is like the start. */
  total: number
  /** When the included searches run out at this pace, if they do before the end. */
  passes: Date | null
}

const DAY_MS = 86_400_000

/**
 * Where a period's searches are heading. Null in its first three days, which
 * say too little, once it is over, and once the included searches are used:
 * then the page says that instead. `included` is 0 on a plan without a limit.
 */
export function usageForecast(used: number, included: number, periodStart: string, periodEnd: string, now = new Date()): UsageForecast | null {
  const start = new Date(periodStart).getTime()
  const end = new Date(periodEnd).getTime()
  const elapsed = now.getTime() - start
  if (!(elapsed >= 3 * DAY_MS) || now.getTime() >= end || used <= 0 || (included > 0 && used >= included))
    return null
  const pace = used / elapsed
  const passes = included > 0 ? start + included / pace : end
  return { total: Math.round(pace * (end - start)), passes: passes < end ? new Date(passes) : null }
}
