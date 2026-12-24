import { describe, expect, it } from 'bun:test'
import { readFileSync } from 'node:fs'
import { Glob } from 'bun'

/**
 * The browser compiles a template's bindings as JavaScript. TypeScript-only
 * syntax there (`billing()!.plan`) passes the type check, then renders as
 * nothing: Billing, Analytics and the playground went out that way. So parse
 * every binding of every page with a client script the way the browser does.
 */
function bindingsIn(source: string): Array<{ line: number, code: string }> {
  // Blank out what is not markup, keeping the line numbers.
  const blank = (text: string) => text.replace(/[^\n]/g, ' ')
  const markup = source
    .replace(/<script\b[\s\S]*?<\/script>/g, blank)
    .replace(/<style\b[\s\S]*?<\/style>/g, blank)
    .replace(/\{\{--[\s\S]*?--\}\}/g, blank)
    .replace(/<!--[\s\S]*?-->/g, blank)
  const found: Array<{ line: number, code: string }> = []
  const add = (index: number, code: string) => found.push({ line: markup.slice(0, index).split('\n').length, code: code.trim() })
  for (const match of markup.matchAll(/\s([:@][\w.:-]+)="([^"]*)"/g)) {
    const [, name, value] = match as unknown as [string, string, string]
    add(match.index, name === ':for' ? value.replace(/^[\s\S]*?\s(?:in|of)\s/, '') : value)
  }
  for (const match of markup.matchAll(/\{\{([\s\S]*?)\}\}/g))
    add(match.index, match[1]!)
  return found
}

/** Why the browser could not compile the binding, or null. */
function syntaxError(code: string): string | null {
  if (!code)
    return null
  const compiles = (body: string): string | null => {
    try {
      // eslint-disable-next-line no-new, no-new-func
      new Function(body)
      return null
    }
    catch (error) {
      return error instanceof Error ? error.message : String(error)
    }
  }
  // An expression, or for a handler, statements.
  return compiles(`return (${code}\n)`) && compiles(`return (async () => { ${code}\n })`)
}

describe('template bindings', () => {
  const pages = [...new Glob('resources/{views,components}/**/*.stx').scanSync('.')]
    .filter(path => /<script\b[^>]*\bclient\b/.test(readFileSync(path, 'utf8')))
    .sort()

  it('are JavaScript the browser can run', () => {
    expect(pages.length).toBeGreaterThan(20)
    const broken = pages.flatMap(path => bindingsIn(readFileSync(path, 'utf8'))
      .flatMap(({ line, code }) => {
        const error = syntaxError(code)
        return error ? [`${path}:${line} ${code} (${error})`] : []
      }))
    expect(broken).toEqual([])
  })

  it('would have caught a TypeScript assertion', () => {
    expect(syntaxError('billing()!.plan.name')).not.toBeNull()
    expect(syntaxError('(row as Row).name')).not.toBeNull()
    expect(syntaxError('open.set(true); load()')).toBeNull()
    expect(bindingsIn('<p\n :if="a() > 1">{{ b() }}</p>\n<li :for="x in rows()">').map(b => b.code)).toEqual(['a() > 1', 'rows()', 'b()'])
  })
})
