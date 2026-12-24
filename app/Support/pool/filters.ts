import { HttpError } from '@stacksjs/error-handling'

/**
 * The two filter languages the engine reads, for the in-memory engine:
 *
 * - native: `country = dk AND (price >= 10 OR kind IN [a, "b c"]) AND NOT x EXISTS`
 * - Typesense: `country:=dk && (price:>=10 || kind:[a, b])`
 *
 * What the engine refuses is refused here too, with the same status, so a
 * filter that works in development works in production. Geo filters need a
 * real node.
 */
export type Predicate = (doc: Record<string, unknown>) => boolean

type Op = '=' | '!=' | '<' | '<=' | '>' | '>='

const badFilter = (at: number) => new HttpError(400, `The filter stops making sense at character ${at + 1}.`)
const unknownColumn = () => new HttpError(422, 'Filters, sorting and facets work on columns: one of the names is not a column of this collection.')

/** A document with no value passes only `!=`, and one with several passes when any of them does. */
function compare(column: string, op: Op, literal: string): Predicate {
  if (op === '!=') {
    const equals = compare(column, '=', literal)
    return doc => !equals(doc)
  }
  return (doc) => {
    const held = doc[column]
    const values = held === undefined || held === null ? [] : Array.isArray(held) ? held : [held]
    return values.some((value) => {
      const [a, b] = typeof value === 'string' ? [value, literal] : [Number(value), literal === 'true' ? 1 : literal === 'false' ? 0 : Number(literal)]
      switch (op) {
        case '=': return a === b
        case '<': return a < b
        case '<=': return a <= b
        case '>': return a > b
        case '>=': return a >= b
      }
    })
  }
}

const all = (parts: Predicate[]): Predicate => doc => parts.every(part => part(doc))
const any = (parts: Predicate[]): Predicate => doc => parts.some(part => part(doc))

/** Reads tokens off the front of the text; whitespace between them means nothing. */
class Reader {
  at = 0
  constructor(readonly text: string, readonly columns: Set<string>) {}

  take(pattern: RegExp): string | null {
    const sticky = new RegExp(`\\s*(?:${pattern.source})`, `y${pattern.flags}`)
    sticky.lastIndex = this.at
    const match = sticky.exec(this.text)
    if (!match)
      return null
    this.at = sticky.lastIndex
    return match[0].trim()
  }

  need(pattern: RegExp): string {
    const taken = this.take(pattern)
    if (taken === null)
      throw badFilter(this.at)
    return taken
  }

  column(pattern: RegExp): string {
    const name = this.need(pattern)
    if (!this.columns.has(name))
      throw unknownColumn()
    return name
  }

  end(): void {
    if (this.text.slice(this.at).trim())
      throw badFilter(this.at)
  }
}

function nativeLiteral(reader: Reader): string {
  const quoted = reader.take(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/)
  return quoted === null ? reader.need(/[^\s()[\],=!<>'"]+/) : quoted.slice(1, -1).replace(/\\(.)/g, '$1')
}

export function nativeFilter(text: string, columns: Iterable<string>): Predicate {
  const reader = new Reader(text, new Set(columns))

  const either = (): Predicate => {
    const parts = [both()]
    while (reader.take(/OR\b/i))
      parts.push(both())
    return any(parts)
  }
  const both = (): Predicate => {
    const parts = [one()]
    while (reader.take(/AND\b/i))
      parts.push(one())
    return all(parts)
  }
  const one = (): Predicate => {
    if (reader.take(/NOT\b/i)) {
      const inner = one()
      return doc => !inner(doc)
    }
    if (reader.take(/\(/)) {
      const inner = either()
      reader.need(/\)/)
      return inner
    }
    if (reader.take(/geo_(?:radius|box)\b/))
      throw new HttpError(422, 'Geo filters need a zig-search node; the in-memory engine has none.')
    const column = reader.column(/[^\s()[\],=!<>'"]+/)
    if (reader.take(/EXISTS\b/i))
      return doc => doc[column] !== undefined && doc[column] !== null
    if (reader.take(/IN\b/i)) {
      reader.need(/\[/)
      const parts = [compare(column, '=', nativeLiteral(reader))]
      while (reader.take(/,/))
        parts.push(compare(column, '=', nativeLiteral(reader)))
      reader.need(/\]/)
      return any(parts)
    }
    return compare(column, reader.need(/!=|<=|>=|=|<|>/) as Op, nativeLiteral(reader))
  }

  const filter = either()
  reader.end()
  return filter
}

export function typesenseFilter(text: string, columns: Iterable<string>): Predicate {
  const reader = new Reader(text, new Set(columns))
  const literal = () => reader.take(/`[^`]*`/)?.slice(1, -1) ?? reader.need(/[^\s()[\],&|`][^()[\],&|`]*/)

  const either = (): Predicate => {
    const parts = [both()]
    while (reader.take(/\|\|/))
      parts.push(both())
    return any(parts)
  }
  const both = (): Predicate => {
    const parts = [one()]
    while (reader.take(/&&/))
      parts.push(one())
    return all(parts)
  }
  const one = (): Predicate => {
    if (reader.take(/\(/)) {
      const inner = either()
      reader.need(/\)/)
      return inner
    }
    const column = reader.column(/[\w.-]+(?=\s*:)/)
    reader.need(/:/)
    const op = (reader.take(/!=|<=|>=|=|<|>/) ?? '=') as Op
    if (!reader.take(/\[/))
      return compare(column, op, literal())
    const values = [literal()]
    while (reader.take(/,/))
      values.push(literal())
    reader.need(/\]/)
    const listed = any(values.map(value => compare(column, '=', value)))
    return op === '!=' ? doc => !listed(doc) : listed
  }

  const filter = either()
  reader.end()
  return filter
}
