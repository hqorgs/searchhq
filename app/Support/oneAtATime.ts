import { cache } from '@stacksjs/cache'
import { log } from '@stacksjs/logging'

/**
 * Run a scheduled job's work unless the run before it is still going: a job's
 * time limit fails it without stopping what it was doing. `seconds` is when to
 * stop believing a run that never said it ended.
 */
export async function oneAtATime(name: string, seconds: number, work: () => Promise<void>): Promise<void> {
  const ran = await cache.lock(`job:${name}`, seconds).get(async () => {
    await work()
    return true
  })
  if (!ran)
    log.warn(`[job] ${name}: skipped, the run before it has not ended`)
}
