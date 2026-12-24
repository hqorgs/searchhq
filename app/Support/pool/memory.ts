import type { CollectionSchemaInput, CurationRule, NamespaceUsage, PoolQuota, SearchQueryInput, SearchResponse, StemLanguage, SynonymRule } from './types'
import { HttpError } from '@stacksjs/error-handling'
import { stemFallbackToken } from './stemming'

/**
 * The in-process engine: what development and the tests use when
 * ZIG_SEARCH_POOL_URL is unset, never production (`poolMode` in runtime.ts).
 */
export interface MemCollection {
  schema: CollectionSchemaInput
  docs: Map<string, Record<string, unknown>>
  synonyms: Map<string, SynonymRule>
  curations: Map<string, CurationRule>
}

export interface MemNamespace {
  name: string
  max_collections: number
  max_documents: number
  searches_per_second: number
  collections: Map<string, MemCollection>
  searches: number
  documents_put: number
  documents_deleted: number
  bytes_in: number
  limited: number
}

export const memNamespaces = new Map<string, MemNamespace>()
export const memKeys = new Map<string, { id: string, key: string, namespace: string, role: string, collections: string }>()

export function resetMemoryPool(): void {
  memNamespaces.clear()
  memKeys.clear()
}

export function getMemNamespace(name: string): MemNamespace {
  const ns = memNamespaces.get(name)
  if (!ns)
    throw new HttpError(404, `Namespace "${name}" does not exist.`)
  return ns
}

export function ensureMemNamespace(name: string, quota: PoolQuota): MemNamespace {
  let ns = memNamespaces.get(name)
  if (!ns) {
    ns = {
      name,
      max_collections: quota.maxCollections,
      max_documents: quota.maxDocuments,
      searches_per_second: quota.searchesPerSecond,
      collections: new Map(),
      searches: 0,
      documents_put: 0,
      documents_deleted: 0,
      bytes_in: 0,
      limited: 0,
    }
    memNamespaces.set(name, ns)
  }
  return ns
}

export function memDescribeNamespace(ns: MemNamespace): NamespaceUsage {
  let docs = 0
  for (const col of ns.collections.values())
    docs += col.docs.size
  return {
    name: ns.name,
    max_collections: ns.max_collections,
    max_documents: ns.max_documents,
    searches_per_second: ns.searches_per_second,
    collections: ns.collections.size,
    documents: docs,
    usage: {
      searches: ns.searches,
      documents_put: ns.documents_put,
      documents_deleted: ns.documents_deleted,
      bytes_in: ns.bytes_in,
      limited: ns.limited,
    },
  }
}

function cosineSim(a: number[], b: number[]): number {
  let dot = 0
  let na = 0
  let nb = 0
  const len = Math.min(a.length, b.length)
  for (let i = 0; i < len; i++) {
    dot += a[i]! * b[i]!
    na += a[i]! * a[i]!
    nb += b[i]! * b[i]!
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb)
  return denom > 0 ? dot / denom : 0
}


function boundedLevenshtein(a: string, b: string, maxDist: number): number {
  if (a === b)
    return 0
  if (Math.abs(a.length - b.length) > maxDist)
    return maxDist + 1

  const prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  const curr = Array.from({ length: b.length + 1 }, () => 0)

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i
    let rowMin = curr[0]!
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      const val = Math.min(
        prev[j]! + 1,
        curr[j - 1]! + 1,
        prev[j - 1]! + cost,
      )
      curr[j] = val
      if (val < rowMin)
        rowMin = val
    }
    if (rowMin > maxDist)
      return maxDist + 1
    for (let j = 0; j <= b.length; j++)
      prev[j] = curr[j]!
  }
  return prev[b.length]!
}

function parseFilterLiteral(raw: string): string {
  const trimmed = raw.trim()
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"'))
    || (trimmed.startsWith('\'') && trimmed.endsWith('\''))
  ) {
    return trimmed.slice(1, -1)
  }
  return trimmed
}

function evaluateFilter(doc: Record<string, unknown>, filterExpr: string): boolean {
  const clauses = filterExpr
    .split(/\s+(?:&&|AND)\s+/i)
    .map(c => c.trim())
    .filter(Boolean)

  for (const clause of clauses) {
    const match = clause.match(/^([a-zA-Z_][\w.-]*)\s*(==|!=|>=|<=|>|<|=)\s*(.+)$/)
    if (!match)
      continue
    const field = match[1]!
    const op = match[2]!
    const rhsRaw = parseFilterLiteral(match[3]!)
    const docVal = doc[field]

    if (docVal === undefined || docVal === null) {
      if (op === '!=')
        continue
      return false
    }

    const docNum = typeof docVal === 'number' ? docVal : Number(docVal)
    const rhsNum = Number(rhsRaw)
    const bothNumeric = rhsRaw !== '' && Number.isFinite(docNum) && Number.isFinite(rhsNum)

    if (op === '=' || op === '==') {
      const matched = bothNumeric
        ? docNum === rhsNum
        : String(docVal).toLowerCase() === rhsRaw.toLowerCase()
      if (!matched)
        return false
    }
    else if (op === '!=') {
      const matched = bothNumeric
        ? docNum !== rhsNum
        : String(docVal).toLowerCase() !== rhsRaw.toLowerCase()
      if (!matched)
        return false
    }
    else if (bothNumeric) {
      if (op === '>' && !(docNum > rhsNum))
        return false
      if (op === '>=' && !(docNum >= rhsNum))
        return false
      if (op === '<' && !(docNum < rhsNum))
        return false
      if (op === '<=' && !(docNum <= rhsNum))
        return false
    }
    else {
      const lhsStr = String(docVal).toLowerCase()
      const rhsStr = rhsRaw.toLowerCase()
      if (op === '>' && !(lhsStr > rhsStr))
        return false
      if (op === '>=' && !(lhsStr >= rhsStr))
        return false
      if (op === '<' && !(lhsStr < rhsStr))
        return false
      if (op === '<=' && !(lhsStr <= rhsStr))
        return false
    }
  }
  return true
}

function parseSortSpec(sortExpr?: string): Array<{ field: string, dir: 1 | -1 }> {
  if (!sortExpr || !sortExpr.trim())
    return []
  return sortExpr
    .split(',')
    .map(part => part.trim())
    .filter(Boolean)
    .map((part) => {
      const [field, rawDir] = part.split(':')
      const dir: 1 | -1 = rawDir?.trim().toLowerCase() === 'asc' ? 1 : -1
      return { field: field!.trim(), dir }
    })
    .filter(spec => spec.field.length > 0)
}

function compareSortValues(a: unknown, b: unknown, dir: 1 | -1): number {
  const aMissing = a === undefined || a === null
  const bMissing = b === undefined || b === null
  if (aMissing && bMissing)
    return 0
  if (aMissing)
    return 1
  if (bMissing)
    return -1

  const aNum = typeof a === 'number' ? a : Number(a)
  const bNum = typeof b === 'number' ? b : Number(b)
  if (Number.isFinite(aNum) && Number.isFinite(bNum) && String(a) !== '' && String(b) !== '') {
    if (aNum === bNum)
      return 0
    return aNum < bNum ? -dir : dir
  }

  const cmp = String(a).localeCompare(String(b), undefined, { sensitivity: 'base' })
  return cmp === 0 ? 0 : cmp * dir
}

export function memSearch(ns: MemNamespace, collectionName: string, query: SearchQueryInput): SearchResponse {
  const started = performance.now()
  const col = ns.collections.get(collectionName)
  if (!col)
    throw new HttpError(404, `Collection "${collectionName}" not found.`)
  ns.searches++

  const stemLang: StemLanguage = col.schema.stem ?? 'none'
  const q = String(query.q ?? '').trim().toLowerCase()
  const rawTerms = q ? q.split(/\s+/).filter(Boolean) : []
  const expandedTerms = new Set<string>(rawTerms)
  if (stemLang !== 'none') {
    for (const t of rawTerms)
      expandedTerms.add(stemFallbackToken(t, stemLang))
  }
  for (const syn of col.synonyms.values()) {
    const group = [syn.root, ...syn.synonyms].filter(Boolean).map(s => String(s).toLowerCase())
    if (group.some(term => expandedTerms.has(term))) {
      for (const term of group)
        expandedTerms.add(term)
    }
  }

  const excluded = new Set<string>()
  const pinned = new Map<string, number>()
  for (const cur of col.curations.values()) {
    const target = cur.rule.query.toLowerCase()
    const matched = cur.rule.match === 'exact' ? q === target : q.includes(target)
    if (!matched)
      continue
    for (const ex of cur.excludes ?? [])
      excluded.add(ex.id)
    for (const inc of cur.includes ?? [])
      pinned.set(inc.id, inc.position)
  }

  const searchFields = query.fields?.length ? query.fields : col.schema.fields
  const vecReq = query.hybrid ?? query.vector
  const maxTypos = Math.max(0, Math.min(2, Number.isFinite(query.typos) ? Math.floor(query.typos!) : 0))
  const filterExpr = query.filter?.trim() || ''

  const candidates: Array<{
    id: string
    lexicalScore: number
    vectorScore: number
    document: Record<string, unknown>
  }> = []

  for (const [id, doc] of col.docs.entries()) {
    if (excluded.has(id))
      continue
    if (filterExpr && !evaluateFilter(doc, filterExpr))
      continue

    let lexicalScore = 0
    if (!q || q === '*') {
      lexicalScore = 1
    }
    else {
      const haystack = searchFields.map(f => String(doc[f] ?? '')).join(' ').toLowerCase()
      const docTokens = haystack.split(/[^a-z0-9\u00C0-\u024F]+/i).filter(Boolean)
      const stemmedTokens = stemLang !== 'none'
        ? new Set(docTokens.map(w => stemFallbackToken(w, stemLang)))
        : null
      for (const term of expandedTerms) {
        if (haystack.includes(term) || (stemmedTokens && stemmedTokens.has(stemFallbackToken(term, stemLang)))) {
          lexicalScore += 1
        }
        else if (maxTypos > 0 && term.length >= 3) {
          let bestDist = maxTypos + 1
          for (const token of docTokens) {
            const dist = boundedLevenshtein(term, token, maxTypos)
            if (dist < bestDist)
              bestDist = dist
            if (bestDist === 1)
              break
          }
          if (bestDist <= maxTypos)
            lexicalScore += Math.max(0.25, 1 - bestDist * 0.25)
        }
      }
    }

    let vectorScore = 0
    if (vecReq && Array.isArray(doc[vecReq.field])) {
      vectorScore = cosineSim(vecReq.values, doc[vecReq.field] as number[])
    }

    candidates.push({ id, lexicalScore, vectorScore, document: doc })
  }

  const scored: Array<{ id: string, score: number, document: Record<string, unknown> }> = []
  if (query.hybrid) {
    const rrfK = Math.max(1, Number.isFinite(query.hybrid.rrf_k) ? Number(query.hybrid.rrf_k) : 60)
    const lexRanks = new Map<string, number>()
    candidates
      .filter(c => c.lexicalScore > 0)
      .sort((a, b) => b.lexicalScore - a.lexicalScore)
      .forEach((c, idx) => lexRanks.set(c.id, idx + 1))

    const vecRanks = new Map<string, number>()
    candidates
      .filter(c => c.vectorScore > 0)
      .sort((a, b) => b.vectorScore - a.vectorScore)
      .forEach((c, idx) => vecRanks.set(c.id, idx + 1))

    for (const c of candidates) {
      const lr = lexRanks.get(c.id)
      const vr = vecRanks.get(c.id)
      const total = (lr ? 1 / (rrfK + lr) : 0) + (vr ? 1 / (rrfK + vr) : 0)
      if (pinned.has(c.id) || total > 0)
        scored.push({ id: c.id, score: Number(total.toFixed(6)), document: c.document })
    }
  }
  else {
    for (const c of candidates) {
      const total = query.vector ? c.vectorScore : c.lexicalScore
      if (pinned.has(c.id) || total > 0 || (!q && !vecReq))
        scored.push({ id: c.id, score: Number(total.toFixed(4)), document: c.document })
    }
  }

  const sortSpecs = parseSortSpec(query.sort)
  scored.sort((a, b) => {
    const pa = pinned.get(a.id) ?? Number.MAX_SAFE_INTEGER
    const pb = pinned.get(b.id) ?? Number.MAX_SAFE_INTEGER
    if (pa !== pb)
      return pa - pb
    for (const spec of sortSpecs) {
      const cmp = compareSortValues(a.document[spec.field], b.document[spec.field], spec.dir)
      if (cmp !== 0)
        return cmp
    }
    return b.score - a.score
  })

  const offset = Math.max(0, Number.isFinite(query.offset) ? Math.floor(query.offset!) : 0)
  const limit = Math.max(1, Math.min(100, Number.isFinite(query.limit) ? Math.floor(query.limit!) : 20))
  const facets: Record<string, Array<{ value: string, count: number }>> = {}
  for (const facetField of query.facets ?? []) {
    const counts = new Map<string, number>()
    for (const hit of scored) {
      const val = hit.document[facetField]
      if (val !== undefined && val !== null) {
        const key = String(val)
        counts.set(key, (counts.get(key) ?? 0) + 1)
      }
    }
    facets[facetField] = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([value, count]) => ({ value, count }))
  }

  return {
    found: scored.length,
    hits: scored.slice(offset, offset + limit),
    facets: Object.keys(facets).length ? facets : undefined,
    took_ms: Number((performance.now() - started).toFixed(2)),
  }
}
