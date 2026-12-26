import { HttpError } from '@stacksjs/error-handling'

/**
 * The two filter languages the engine reads, for the in-memory engine:
 *
 * - native: `country = dk AND (price >= 10 OR kind IN [a, "b c"]) AND NOT x EXISTS`
 * - Typesense: `country:=dk && (price:>=10 || kind:[a, b])`
 *
 * What the engine refuses is refused here too, with the same status, so a
 * filter that works in development works in production. Supports native
 * `geo_radius(col, lat, lng, meters)` and `geo_box(col, south, west, north, east)`.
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

export function parseGeoPoint(value: unknown): [number, number] | null {
  if (Array.isArray(value) && value.length >= 2) {
    const lat = Number(value[0])
    const lng = Number(value[1])
    if (Number.isFinite(lat) && Number.isFinite(lng))
      return [lat, lng]
  }
  else if (value && typeof value === 'object') {
    const pt = value as { lat?: unknown, lng?: unknown }
    const lat = Number(pt.lat)
    const lng = Number(pt.lng)
    if (Number.isFinite(lat) && Number.isFinite(lng))
      return [lat, lng]
  }
  return null
}

export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6_371_000
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

function geoNumber(reader: Reader): number {
  const raw = reader.need(/-?\d+(?:\.\d+)?/)
  const value = Number(raw)
  if (!Number.isFinite(value))
    throw badFilter(reader.at)
  return value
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
    if (reader.take(/geo_radius\b/i)) {
      reader.need(/\(/)
      const column = reader.column(/[^\s()[\],=!<>'"]+/)
      reader.need(/,/)
      const lat = geoNumber(reader)
      reader.need(/,/)
      const lng = geoNumber(reader)
      reader.need(/,/)
      const radiusMeters = geoNumber(reader)
      reader.need(/\)/)
      if (radiusMeters < 0)
        throw badFilter(reader.at)
      return (doc) => {
        const pt = parseGeoPoint(doc[column])
        return pt !== null && haversineMeters(lat, lng, pt[0], pt[1]) <= radiusMeters
      }
    }
    if (reader.take(/geo_box\b/i)) {
      reader.need(/\(/)
      const column = reader.column(/[^\s()[\],=!<>'"]+/)
      reader.need(/,/)
      const south = geoNumber(reader)
      reader.need(/,/)
      const west = geoNumber(reader)
      reader.need(/,/)
      const north = geoNumber(reader)
      reader.need(/,/)
      const east = geoNumber(reader)
      reader.need(/\)/)
      return (doc) => {
        const pt = parseGeoPoint(doc[column])
        if (!pt)
          return false
        const [lat, lng] = pt
        const inLat = lat >= south && lat <= north
        const inLng = west <= east ? (lng >= west && lng <= east) : (lng >= west || lng <= east)
        return inLat && inLng
      }
    }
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
