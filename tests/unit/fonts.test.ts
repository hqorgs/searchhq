import { describe, expect, it } from 'bun:test'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const read = (path: string) => readFileSync(resolve(import.meta.dir, '../..', path))

// The page server lets a browser keep a file for a year when its name says
// what is in it, so a changed font needs a changed name.
describe('the fonts', () => {
  const styles = read('resources/assets/styles/tokens.css').toString()
  const used = [...styles.matchAll(/url\('([^']+\.woff2)'\)/g)].map(match => match[1]!)

  it('are named after what is in them', () => {
    expect(used).toHaveLength(2)
    for (const path of used)
      expect(path).toContain(`.${createHash('sha256').update(read(`public${path}`)).digest('hex').slice(0, 16)}.woff2`)
  })

  it('are preloaded by the name the styles use, or they would load twice', () => {
    const preloaded = /href: '([^']+\.woff2)'/.exec(read('config/ui.ts').toString())?.[1]
    expect(used).toContain(preloaded!)
  })
})
