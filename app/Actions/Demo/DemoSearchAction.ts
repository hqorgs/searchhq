import { Action } from '@stacksjs/actions/runtime'
import { DEMO_CATEGORIES, searchDemo } from '../../Support/demo'

export default new Action({
  name: 'DemoSearchAction',
  description: 'The public instant-search demo: prefixes, stemming, typo tolerance and facets over a small sample collection',
  method: 'GET',

  async handle(request) {
    const q = String(request.get('q') ?? '').trim().slice(0, 200)
    const category = String(request.get('category') ?? '').trim().toLowerCase()
    const stem = ['none', 'false', '0'].includes(String(request.get('stem') ?? 'en').trim().toLowerCase()) ? 'none' : 'en'
    const asked = Number(request.get('typos') ?? 1)
    const typos = Number.isFinite(asked) ? Math.max(0, Math.min(2, Math.trunc(asked))) : 1

    const { hits, found, facets, took_ms, engine } = await searchDemo({ q, category: DEMO_CATEGORIES.includes(category) ? category : '', stem, typos })
    return new Response(JSON.stringify({
      data: {
        query: q,
        engine,
        stem,
        typos,
        found,
        took_ms,
        facets: { category: facets?.category ?? [] },
        hits: hits.map(({ id, ranking, document: { keywords, ...document } }) => ({ id, typos: ranking?.typos ?? 0, document })),
      },
    }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Cross-Origin-Resource-Policy': 'cross-origin',
        'Cache-Control': 'no-store',
      },
    })
  },
})
