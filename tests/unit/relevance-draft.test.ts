import { describe, expect, it } from 'bun:test'
import { curatedOrder, documentLabel, newRuleId, readRuleLink, ruleHref } from '../../resources/functions/relevanceDraft'

describe('a rule started from a search', () => {
  it('survives its link', () => {
    const link = { project: 'p-1', collection: 'shop', query: 'röd & blå?', pin: 'a/b #1' }
    expect(readRuleLink(new URL(ruleHref(link), 'https://x.test').search)).toEqual({ ...link, hide: undefined })
    expect(readRuleLink('?collection=shop&query=a')?.project).toBeUndefined()
    for (const search of ['', '?collection=shop', '?query=a', '?collection=shop&query=%20'])
      expect(readRuleLink(search)).toBeNull()
  })

  it('gets an id no other rule has', () => {
    expect(newRuleId('Röd  Sko!', [])).toBe('rod-sko')
    expect(newRuleId('Röd  Sko!', ['rod-sko', 'rod-sko-2'])).toBe('rod-sko-3')
    expect(newRuleId('靴', ['rule'])).toBe('rule-2')
    expect(newRuleId('a'.repeat(200), []).length).toBeLessThanOrEqual(64)
  })

  it('previews where pinned and hidden documents go', () => {
    const hits = ['1', '2', '3', '4'].map(id => ({ id, label: `Shoe ${id}` }))
    const order = curatedOrder(hits, [{ id: '9', position: 2 }, { id: '3', position: 1 }], ['1'])
    expect(order.map(hit => hit.id)).toEqual(['3', '9', '2', '4'])
    expect(order.slice(0, 2)).toEqual([{ id: '3', label: 'Shoe 3', change: 'pinned' }, { id: '9', label: '', change: 'pinned' }])
  })

  it('names a document by its first searchable text', () => {
    expect(documentLabel({ id: '1', price: 3, title: ' ', body: 'Red shoe' }, ['title', 'body'])).toBe('Red shoe')
    expect(documentLabel({ id: '1' }, ['title'])).toBe('')
  })
})
