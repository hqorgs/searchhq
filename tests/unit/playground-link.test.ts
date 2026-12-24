import { describe, expect, it } from 'bun:test'
import { filterStarts, playgroundHref, readPlaygroundLink, sortChoices } from '../../resources/functions/playgroundLink'

describe('a playground search in its address', () => {
  const read = (href: string) => readPlaygroundLink(new URL(href, 'https://x.test').search)

  it('survives its link', () => {
    const link = { project: 'p-1', collection: 'shop', q: 'röd & blå?', filter: 'price >= 3 AND tag = "a,b"', sort: '-price', facets: 'tag,brand', api: 'typesense', mode: 'hybrid', typos: 0, field: 'embedding', vector: '[0.1, 0.2]' } as const
    expect(read(playgroundHref(link))).toEqual(link)
  })

  it('names only what differs from an empty playground', () => {
    expect(playgroundHref({ project: 'p-1', q: '', api: 'native', mode: 'lexical', typos: 1 })).toBe('/dashboard/playground?project=p-1')
    expect(playgroundHref({})).toBe('/dashboard/playground')
    expect(playgroundHref({ vector: `[${'0.123456789,'.repeat(400)}1]` })).toBe('/dashboard/playground')
  })

  it('reads an unknown choice as the default', () => {
    expect(readPlaygroundLink('?api=x&mode=y&typos=9')).toMatchObject({ api: 'native', mode: 'lexical', typos: 1 })
  })
})

describe('the choices a collection allows', () => {
  const columns = [{ name: 'price', type: 'float' }, { name: 'brand', type: 'keyword' }, { name: 'place', type: 'geo' }]

  it('orders in the words of each API', () => {
    expect(sortChoices(columns, 'native').map(choice => choice.value)).toEqual(['price', '-price', 'brand', '-brand'])
    expect(sortChoices(columns, 'typesense').map(choice => choice.value)).toEqual(['price:asc', 'price:desc', 'brand:asc', 'brand:desc'])
  })

  it('starts a filter in the words of each API', () => {
    expect(filterStarts(columns, 'native').map(choice => choice.value)).toEqual(['price >= ', 'brand = '])
    expect(filterStarts(columns, 'typesense').map(choice => choice.value)).toEqual(['price:>=', 'brand:='])
  })
})
