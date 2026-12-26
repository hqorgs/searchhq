import { describe, expect, it } from 'bun:test'
import { nativeFilter } from '../../app/Support/pool/filters'
import { ensureMemNamespace, memPutDocuments, memSearch, resetMemoryPool } from '../../app/Support/pool/memory'

describe('in-memory native geo filters', () => {
  const trails = [
    { id: '1', name: 'Mist Trail', country: 'US', coords: [37.732, -119.558] },
    { id: '2', name: 'Angels Landing', country: 'US', coords: [37.269, -112.948] },
    { id: '3', name: 'Zugspitze', country: 'DE', coords: [47.421, 10.985] },
    { id: '4', name: 'No Coords', country: 'US' },
  ]

  it('filters documents by geo_radius in meters', () => {
    const match = nativeFilter('country = "US" AND geo_radius(coords, 37.745, -119.533, 5000)', ['country', 'coords'])
    expect(trails.filter(match).map(t => t.id)).toEqual(['1'])
  })

  it('filters documents by geo_box (south, west, north, east)', () => {
    const match = nativeFilter('geo_box(coords, 37.0, -120.0, 38.0, -112.0)', ['coords'])
    expect(trails.filter(match).map(t => t.id)).toEqual(['1', '2'])
  })

  it('rejects unknown geo columns with 422', () => {
    expect(() => nativeFilter('geo_radius(missing, 37.7, -119.5, 1000)', ['coords'])).toThrow()
  })

  it('sorts hits by geo distance in memSearch', () => {
    resetMemoryPool()
    const ns = ensureMemNamespace('geo-test', { tier: 'free', maxCollections: 5, maxDocuments: 100, searchesPerSecond: 10 })
    ns.collections.set('trails', {
      schema: { name: 'trails', fields: ['name'], columns: [{ name: 'country', type: 'keyword' }, { name: 'coords', type: 'geo' }] },
      docs: new Map(),
      synonyms: new Map(),
      curations: new Map(),
    })
    memPutDocuments('geo-test', 'trails', trails)

    const nearest = memSearch(ns, 'trails', { q: '*', sort: 'coords@37.27:-112.95' })
    expect(nearest.hits.map(h => h.id)).toEqual(['2', '1', '3', '4'])
    resetMemoryPool()
  })
})
