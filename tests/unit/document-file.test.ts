import { describe, expect, it } from 'bun:test'
import { importDocuments } from '../../resources/components/DocumentImport'
import { documentBatches, readDocumentFile } from '../../resources/functions/documentFile'

const shop = {
  fields: ['title'],
  columns: [{ name: 'price', type: 'float' }, { name: 'stock', type: 'int' }, { name: 'tags', type: 'keyword' }, { name: 'place', type: 'geo' }],
}
const read = (name: string, text: string) => readDocumentFile(name, text, shop)

describe('importing documents', () => {
  const file = (lines: number) => read('a.ndjson', Array.from({ length: lines }, (_, index) => `{"id":"${index + 1}"}\n\n`).join(''))
  const answer = (put: number, rest = {}) => ({ status: 200, data: { data: { put, failed: 0, refused: 0, errors: [], ...rest } } })

  it('sends every document and names refused ones by their line in the file', async () => {
    const sizes: number[] = []
    const result = await importDocuments(file(1500), async (documents) => {
      sizes.push(documents.length)
      return sizes.length === 1 ? answer(1000) : answer(499, { failed: 1, errors: [{ line: 2, error: 'NoId' }] })
    })
    expect(sizes).toEqual([1000, 500])
    // Every other line of the file is blank, so document 1002 is on line 2003.
    expect(result).toEqual({ sent: 1500, stored: 1499, problems: [{ line: 2003, message: 'Not indexed: it has no id.' }], stopped: '' })
  })

  it('ends at the plan limit, at a failure and when asked to', async () => {
    const full = await importDocuments(file(2500), async () => answer(900, { refused: 100 }))
    expect(full).toMatchObject({ sent: 1000, stored: 900 })
    expect(full.stopped).toContain('plan\'s document limit')
    expect(await importDocuments(file(1), async () => ({ status: 502, data: { error: 'No answer.' } }))).toMatchObject({ sent: 0, stopped: 'No answer.' })
    let batches = 0
    expect(await importDocuments(file(2500), async () => answer(1000), { onProgress: () => batches++, cancelled: () => batches === 1 })).toMatchObject({ sent: 1000, stopped: 'You stopped the import.' })
  })
})

describe('a file of documents', () => {
  it('reads NDJSON and names the lines it cannot read', () => {
    expect(read('shop.ndjson', '\uFEFF{"id":"1"}\r\n\r\n{"id":\n[1]\n{"id":"2"}\n')).toEqual({
      counts: 'line',
      documents: [{ line: 1, document: { id: '1' } }, { line: 5, document: { id: '2' } }],
      problems: [{ line: 3, message: 'It is not valid JSON.' }, { line: 4, message: 'It is not a JSON object.' }],
    })
  })

  it('reads a JSON array and a single object', () => {
    expect(read('shop.json', '[\n{"id":"1"},\n7]')).toEqual({
      counts: 'item',
      documents: [{ line: 1, document: { id: '1' } }],
      problems: [{ line: 2, message: 'It is not a JSON object.' }],
    })
    expect(read('one.json', '{\n  "id": "1"\n}').documents).toEqual([{ line: 1, document: { id: '1' } }])
  })

  it('types CSV cells by the schema and leaves text alone', () => {
    const { documents, problems } = read('shop.csv', 'id,title,price,stock,tags,place\n007,42,9.50,3,"[""a"",""b""]","48.85,2.35"\n8,"[Sale] Red, ""big""\nshoe",,true,red,\n')
    expect(problems).toEqual([])
    expect(documents).toEqual([
      { line: 2, document: { id: '007', title: '42', price: 9.5, stock: 3, tags: ['a', 'b'], place: [48.85, 2.35] } },
      { line: 3, document: { id: '8', title: '[Sale] Red, "big"\nshoe', stock: true, tags: 'red' } },
    ])
  })

  it('keeps the line numbers right after a cell with line breaks', () => {
    expect(read('shop.csv', 'id,title,price\n1,"a\nb",1\n2,c,cheap\n3,d\n4,"open\n').problems).toEqual([
      { line: 4, message: '"price" must be a number, not "cheap".' },
      { line: 5, message: 'It has 2 cells and the first row has 3.' },
      { line: 6, message: 'A quote opened here is never closed.' },
    ])
  })

  it('reads tabs and semicolons', () => {
    expect(read('shop.tsv', 'id\ttitle\n1\ta,b').documents[0]!.document).toEqual({ id: '1', title: 'a,b' })
    expect(read('shop.csv', 'id;title\n1;a').documents[0]!.document).toEqual({ id: '1', title: 'a' })
  })

  it('refuses a header that would lose a column', () => {
    expect(read('shop.csv', 'id,title,title\n1,a,b')).toMatchObject({ documents: [], problems: [{ line: 1 }] })
  })

  it('finds nothing in an empty file', () => {
    for (const name of ['a.csv', 'a.ndjson'])
      expect(read(name, '\n')).toMatchObject({ documents: [], problems: [] })
  })

  it('splits by count and by size, and keeps the order', () => {
    const documents = Array.from({ length: 5 }, (_, index) => ({ line: index + 1, document: { id: String(index) } }))
    expect(documentBatches(documents, 2).map(batch => batch.map(entry => entry.line))).toEqual([[1, 2], [3, 4], [5]])
    expect(documentBatches(documents, 1000, 20).map(batch => batch.length)).toEqual([2, 2, 1])
    expect(documentBatches([])).toEqual([])
  })
})
