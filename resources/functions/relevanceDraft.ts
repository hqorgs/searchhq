/** Starts a synonym or curation rule from a search, and shows what it would change before it is saved. */

export interface RuleLink { project?: string, collection: string, query: string, pin?: string, hide?: string }

/** The relevance page with a rule filled in: a synonym for the query, or a curation when a document is named. */
export function ruleHref({ project, collection, query, pin, hide }: RuleLink): string {
  return `/dashboard/relevance?${new URLSearchParams({ ...(project && { project }), collection, query, ...(pin && { pin }), ...(hide && { hide }) })}`
}

/** What `ruleHref` asked for, or null when the address asks for nothing. */
export function readRuleLink(search: string | Record<string, string>): RuleLink | null {
  const params = new URLSearchParams(search)
  const [collection, query] = [params.get('collection'), params.get('query')?.trim()]
  if (!collection || !query)
    return null
  return { project: params.get('project') || undefined, collection, query, pin: params.get('pin') || undefined, hide: params.get('hide') || undefined }
}

/** An id for a new rule about a query that no rule has yet. */
export function newRuleId(query: string, taken: string[]): string {
  const base = query.normalize('NFKD').replace(/[\u0300-\u036F]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48).replace(/^-|-$/g, '') || 'rule'
  let id = base
  for (let n = 2; taken.includes(id); n++)
    id = `${base}-${n}`
  return id
}

export interface PreviewHit { id: string, label: string, change: 'pinned' | '' }

/** The first text a document has in its searchable fields. */
export function documentLabel(document: Record<string, unknown>, fields: string[]): string {
  const text = fields.map(field => document[field]).find(value => typeof value === 'string' && value.trim())
  return typeof text === 'string' ? text.slice(0, 120) : ''
}

/** The order results take under a curation: hidden ones gone, each pin at its position. */
export function curatedOrder(hits: Array<{ id: string, label: string }>, pins: Array<{ id: string, position: number }>, hidden: string[]): PreviewHit[] {
  const label = (id: string): string => hits.find(hit => hit.id === id)?.label ?? ''
  const order: PreviewHit[] = hits
    .filter(hit => !hidden.includes(hit.id) && !pins.some(pin => pin.id === hit.id))
    .map(hit => ({ ...hit, change: '' }))
  for (const pin of [...pins].sort((a, b) => a.position - b.position))
    order.splice(pin.position - 1, 0, { id: pin.id, label: label(pin.id), change: 'pinned' })
  return order
}
