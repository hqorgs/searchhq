import { describe, expect, it } from 'bun:test'
import { nativeFilter } from '../../app/Support/pool/filters'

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
})
