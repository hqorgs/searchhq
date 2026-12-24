import { describe, expect, it } from 'bun:test'
import { filterLocalItems, parseItems } from '../../resources/components/elements/search-client'
import { siteSearchItems } from '../../resources/data/siteSearch'

describe('the search over the docs', () => {
  const find = (query: string) => filterLocalItems(parseItems(JSON.stringify(siteSearchItems)), query, 6)

  it('finds words that are only in the text or the code, and opens that section', () => {
    expect(find('X-Signature').map(item => item.href)).toContain('/docs/audit-log#check-the-signature')
    expect(find('cors-origins')[0]!.href).toBe('/docs/pantry-and-cli#let-browsers-search-it')
    expect(find('scoped key visitor')[0]!.href).toBe('/docs/web-component#limit-what-each-visitor-can-find')
  })

  it('puts a name that matches before a text that does', () => {
    expect(find('quickstart')[0]!.title).toBe('Quickstart')
    expect(find('pricing')[0]!.href).toBe('/pricing')
  })

  it('has no two entries for one place', () => {
    const ids = siteSearchItems.map(item => item.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})
