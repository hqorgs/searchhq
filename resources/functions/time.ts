/** A time from the API as a Date, or null. One that names no zone is UTC, as the database keeps it. */
export function parseTime(value: unknown): Date | null {
  if (!value)
    return null
  const text = String(value)
  const zoneless = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(text)
  const date = new Date(zoneless ? `${text.replace(' ', 'T')}Z` : text)
  return Number.isNaN(date.getTime()) ? null : date
}

/** The day in the reader's own zone: `Dec 24, 2026`, or `-` when there is none. */
export function day(value: unknown): string {
  return parseTime(value)?.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) ?? '-'
}

/** The day and time in the reader's own zone: `Dec 24, 2026, 8:15 PM`, or `-`. */
export function moment(value: unknown): string {
  return parseTime(value)?.toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) ?? '-'
}

/** A day in the reader's own zone, as a date field holds it: `2026-12-24`. */
export function dateField(date: Date): string {
  return [String(date.getFullYear()).padStart(4, '0'), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
}

/** The first or last moment of a date field's day in the reader's own zone, as the API reads it. Empty when it is no date. */
export function dayEdge(field: string, edge: 'start' | 'end'): string {
  const date = new Date(`${field}T${edge === 'start' ? '00:00:00.000' : '23:59:59.999'}`)
  return Number.isNaN(date.getTime()) ? '' : date.toISOString()
}

/** The reader's own zone: `Europe/Paris`. */
export function timeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone
}
