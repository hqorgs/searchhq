import { describe, expect, it } from 'bun:test'
import css from '../../config/css'

/**
 * A class naming a colour that does not exist is dropped without a word, and
 * the browser falls back to a light grey border or no colour at all. A raw
 * colour does not follow the theme. Views use the roles in config/css.ts.
 */
const views = [...new Bun.Glob('resources/{views,components,partials}/**/*.stx').scanSync('.')]
const colors = (css.theme as { extend: { colors: Record<string, Record<string, string>> } }).extend.colors
const known = new Set([
  ...Object.keys(css.roles),
  ...Object.entries(colors).flatMap(([group, shades]) => Object.keys(shades).map(shade => `${group}-${shade}`)),
])
const families = [...new Set([...known].map(name => name.split('-')[0]!)), 'border', 'muted', 'foreground', 'background', 'card', 'primary']
const PROPERTY = String.raw`(?<![\w-])(?:[a-z-]+:)*(?:bg|text|border|divide|ring|fill|outline|placeholder|from|to|via)-`

describe('colours in views', () => {
  it('name a role that exists', async () => {
    const unknown: string[] = []
    const pattern = new RegExp(`${PROPERTY}((?:${families.join('|')})(?:-[a-z0-9-]+)?)(?![\\w-])`, 'g')
    for (const file of views) {
      for (const [className, role] of (await Bun.file(file).text()).matchAll(pattern)) {
        if (!known.has(role!))
          unknown.push(`${file}: ${className}`)
      }
    }
    expect(unknown).toEqual([])
  })

  it('are never written out', async () => {
    const raw: string[] = []
    const pattern = new RegExp(`${PROPERTY}(?:\\[#[0-9a-f]+\\]|(?:white|black|(?:slate|gray|zinc|neutral|red|orange|amber|yellow|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|pink|rose)-\\d+)(?![\\w-]))`, 'gi')
    for (const file of views) {
      for (const [className] of (await Bun.file(file).text()).matchAll(pattern))
        raw.push(`${file}: ${className}`)
    }
    expect(raw).toEqual([])
  })
})
