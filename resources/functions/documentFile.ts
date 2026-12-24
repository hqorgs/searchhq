/**
 * Reads a file of documents in the browser: NDJSON, a JSON array or object,
 * CSV or TSV. Every document keeps the line it came from, so whatever cannot be
 * read or indexed is reported by a line the person can find.
 */

export interface FileCollection {
  fields: string[]
  columns: Array<{ name: string, type: string }>
}

export interface FileDocument { line: number, document: Record<string, unknown> }
export interface FileProblem { line: number, message: string }

export interface DocumentFile {
  /** What `line` counts: lines of the file, or items of a JSON array. */
  counts: 'line' | 'item'
  documents: FileDocument[]
  problems: FileProblem[]
}

const SAMPLE_VALUES: Record<string, unknown> = { int: 1, float: 9.5, keyword: 'example', geo: [52.37, 4.9] }

/** A first document for `collection`, as JSON. Its id is one that a real document is unlikely to have, so indexing it replaces nothing. */
export function sampleDocument(collection: FileCollection & { id?: string }): string {
  const document: Record<string, unknown> = { [collection.id || 'id']: 'example-document' }
  for (const field of collection.fields)
    document[field] ??= `Example ${field}`
  for (const { name, type } of collection.columns)
    document[name] ??= SAMPLE_VALUES[type] ?? 'example'
  return JSON.stringify(document)
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

function readJson(text: string): DocumentFile {
  const file: DocumentFile = { counts: 'item', documents: [], problems: [] }
  const add = (value: unknown, line: number): void => {
    if (isObject(value))
      file.documents.push({ line, document: value })
    else
      file.problems.push({ line, message: 'It is not a JSON object.' })
  }
  let whole: unknown
  try {
    whole = JSON.parse(text)
  }
  catch {
    file.counts = 'line'
    text.split('\n').forEach((source, index) => {
      if (!source.trim())
        return
      try {
        add(JSON.parse(source), index + 1)
      }
      catch {
        file.problems.push({ line: index + 1, message: 'It is not valid JSON.' })
      }
    })
    return file
  }
  for (const [index, value] of (Array.isArray(whole) ? whole : [whole]).entries())
    add(value, index + 1)
  return file
}

interface Row { line: number, cells: string[] }

/** RFC 4180 rows: a quoted cell may hold the delimiter, line breaks and doubled quotes. */
function readRows(text: string, delimiter: string): { rows: Row[], unclosed: number } {
  const rows: Row[] = []
  let line = 1
  let row: Row = { line, cells: [] }
  let cell = ''
  let quotedSince = 0
  const endCell = (): void => {
    row.cells.push(cell)
    cell = ''
  }
  const endRow = (): void => {
    endCell()
    if (row.cells.length > 1 || row.cells[0]!.trim())
      rows.push(row)
  }
  for (let at = 0; at < text.length; at++) {
    const char = text[at]!
    if (char === '\n')
      line++
    if (quotedSince) {
      if (char !== '"')
        cell += char
      else if (text[at + 1] === '"')
        cell += text[++at]
      else
        quotedSince = 0
    }
    else if (char === '"' && cell === '') {
      quotedSince = line
    }
    else if (char === delimiter) {
      endCell()
    }
    else if (char === '\n') {
      endRow()
      row = { line, cells: [] }
    }
    else if (char !== '\r' || text[at + 1] !== '\n') {
      cell += char
    }
  }
  if (!quotedSince)
    endRow()
  return { rows, unclosed: quotedSince }
}

/** A cell as the collection's schema has it. Text stays text, whatever it looks like. */
function readCell(name: string, cell: string, collection: FileCollection): unknown {
  const type = collection.columns.find(column => column.name === name)?.type
  if (type === 'int' || type === 'float') {
    const word = cell.trim().toLowerCase()
    if (type === 'int' && (word === 'true' || word === 'false'))
      return word === 'true'
    const number = Number(word)
    if (!Number.isFinite(number) || (type === 'int' && !Number.isInteger(number)))
      throw new Error(`"${name}" must be ${type === 'int' ? 'a whole number' : 'a number'}, not "${cell}".`)
    return number
  }
  if (type === 'geo' && !/^\s*[[{]/.test(cell)) {
    const place = cell.split(',').map(Number)
    if (place.length !== 2 || !cell.trim() || place.some(part => !Number.isFinite(part)))
      throw new Error(`"${name}" must be a latitude and a longitude, such as "48.85,2.35".`)
    return place
  }
  // A list of keywords or a vector is written as JSON.
  if (!collection.fields.includes(name) && /^\s*[[{]/.test(cell)) {
    try {
      return JSON.parse(cell)
    }
    catch {
      return cell
    }
  }
  return cell
}

function readTable(text: string, delimiter: string, collection: FileCollection): DocumentFile {
  const file: DocumentFile = { counts: 'line', documents: [], problems: [] }
  const { rows: [header, ...rows], unclosed } = readRows(text, delimiter)
  const names = header?.cells.map(name => name.trim()) ?? []
  if (header && (names.includes('') || new Set(names).size !== names.length)) {
    file.problems.push({ line: header.line, message: 'The first row must name every column, each name once.' })
    return file
  }
  for (const { line, cells } of rows) {
    if (cells.length !== names.length) {
      file.problems.push({ line, message: `It has ${cells.length} ${cells.length === 1 ? 'cell' : 'cells'} and the first row has ${names.length}.` })
      continue
    }
    try {
      // An empty cell is a value the document does not have.
      const values = names.flatMap((name, index) => cells[index] === '' ? [] : [[name, readCell(name, cells[index]!, collection)] as const])
      file.documents.push({ line, document: Object.fromEntries(values) })
    }
    catch (error) {
      file.problems.push({ line, message: (error as Error).message })
    }
  }
  if (unclosed)
    file.problems.push({ line: unclosed, message: 'A quote opened here is never closed.' })
  return file
}

export function readDocumentFile(name: string, contents: string, collection: FileCollection): DocumentFile {
  const text = contents.replace(/^\uFEFF/, '')
  if (/\.tsv$/i.test(name))
    return readTable(text, '\t', collection)
  if (/\.csv$/i.test(name)) {
    const header = text.slice(0, text.indexOf('\n') + 1 || undefined)
    return readTable(text, header.includes(';') && !header.includes(',') ? ';' : ',', collection)
  }
  return readJson(text)
}

/** The documents in requests of at most `most` documents and about `characters` characters. */
export function documentBatches(documents: FileDocument[], most = 1000, characters = 4_000_000): FileDocument[][] {
  const batches: FileDocument[][] = []
  let size = 0
  for (const entry of documents) {
    const length = JSON.stringify(entry.document).length
    const batch = batches.at(-1)
    if (!batch || batch.length >= most || size + length > characters) {
      batches.push([entry])
      size = length
    }
    else {
      batch.push(entry)
      size += length
    }
  }
  return batches
}
