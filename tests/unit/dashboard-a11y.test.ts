/**
 * Keyboard, focus and motion on the dashboard (#2): the analytics chart can
 * be read day by day without a pointer, no control hides its focus without
 * drawing a ring instead, and nothing on the signed-in pages moves.
 */
import { describe, expect, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = join(import.meta.dir, '../..')
const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8')
const dashboardViews = readdirSync(join(ROOT, 'resources/views/dashboard'))
  .filter(name => name.endsWith('.stx'))
  .map(name => ({ name, source: read(`resources/views/dashboard/${name}`) }))
const dashboardChrome = ['resources/views/layouts/dashboard.stx', 'resources/components/AppTopbar.stx', 'resources/components/TeamSwitcher.stx']
  .map(path => ({ name: path, source: read(path) }))

describe('the analytics chart', () => {
  const page = read('resources/views/dashboard/analytics.stx')
  const chart = page.match(/<div tabindex="0" role="group"[^>]*>/)?.[0] ?? ''

  test('takes focus, names itself and listens for keys', () => {
    expect(chart).toContain('aria-label="Searches per day. Use the left and right arrow keys to read each day."')
    expect(chart).toContain('@keydown="stepDay"')
    expect(chart).toContain('focus-visible:ring-2')
  })

  test('walks a day at a time with the arrows, and to either end with Home and End', () => {
    const step = page.slice(page.indexOf('function stepDay'), page.indexOf('/** A plan\'s limit'))
    expect(step).toContain('{ ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: days.length - 1 }')
    expect(step).toContain('event.preventDefault()')
    expect(step).toContain('Math.min(days.length - 1, Math.max(0, next))')
  })

  test('reads the chosen day out, and keeps the table for every day', () => {
    expect(page).toMatch(/<p :if="shownDay\(\)" class="[^"]*" aria-live="polite">/)
    expect(page).toContain('<summary class="text-fg-muted hover:text-fg cursor-pointer">Show as a table</summary>')
  })
})

describe('every dashboard page', () => {
  test('draws a focus ring wherever it removes the outline', () => {
    for (const { name, source } of [...dashboardViews, ...dashboardChrome]) {
      for (const classes of source.match(/class="[^"]*focus-visible:outline-none[^"]*"/g) ?? [])
        expect({ name, ring: classes.includes('focus-visible:ring-2') }).toEqual({ name, ring: true })
    }
  })

  test('moves nothing, so reduced motion has nothing to stop', () => {
    for (const { name, source } of [...dashboardViews, ...dashboardChrome])
      expect({ name, moves: /animate-(?!none)|translate-|transition-(all|transform)/.test(source) }).toEqual({ name, moves: false })
  })
})
