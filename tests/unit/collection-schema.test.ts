import { describe, expect, it } from 'bun:test'
import { readColumns, readFields, schemaChanges, writeColumns } from '../../resources/functions/collectionSchema'

describe('a collection\'s schema as text', () => {
  it('reads and writes fields and columns', () => {
    expect(readFields(' title, body,,title ')).toEqual(['title', 'body'])
    expect(readColumns('price:float, brand, size : int,')).toEqual([{ name: 'price', type: 'float' }, { name: 'brand', type: 'keyword' }, { name: 'size', type: 'int' }])
    expect(readColumns('')).toEqual([])
    expect(writeColumns([{ name: 'price', type: 'float' }, { name: 'brand', type: 'keyword' }])).toBe('price:float, brand:keyword')
  })

  it('says what a change does', () => {
    const before = { fields: ['title', 'body'], columns: [{ name: 'price', type: 'int' }, { name: 'kind', type: 'keyword' }] }
    expect(schemaChanges(before, before)).toEqual([])
    expect(schemaChanges(before, { fields: ['title', 'notes'], columns: [{ name: 'price', type: 'float' }, { name: 'brand', type: 'keyword' }] })).toEqual([
      'Searches notes as text.',
      'Stops searching body as text.',
      'Adds the column brand (keyword).',
      'brand is searched as text too: a keyword added later always is.',
      'Changes the type of price to float.',
      'Drops the column kind. Filters, sorting and facets on it stop working.',
    ])
  })
})
