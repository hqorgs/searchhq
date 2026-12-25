import type { PoolProject } from './namespaces'
import type { CurationRule, SynonymRule } from './types'
import { HttpError } from '@stacksjs/error-handling'
import { memCollection } from './memory'
import { projectEngineKey } from './namespaces'
import { engineFetch, engineList, enginePathPart, isLivePool } from './runtime'

/**
 * Synonyms and curations.
 *
 * The engine keeps rules in named sets that a collection points at. SearchHQ
 * gives each collection one set of each kind, named after it, made with its
 * first rule. They apply to searches through the Typesense API and the native
 * one, where curations are for searches by words, not by vector. The
 * Meilisearch API has synonyms of its own, in the index settings.
 */
export const RULE_KINDS = ['synonym_sets', 'curation_sets'] as const
type RuleKind = typeof RULE_KINDS[number]

const MAX_RULES = 5000
const MAX_RULE_ITEMS = 100
const MAX_TERM_LENGTH = 200

export async function ignoreMissing<T>(request: Promise<T>): Promise<T | null> {
  try {
    return await request
  }
  catch (error) {
    if (error instanceof HttpError && error.status === 404)
      return null
    throw error
  }
}

/** The collection `name` is or is an alias of, and the sets of `kind` it points at. Throws a 404 when there is none. */
async function attachedSets(key: string, name: string, kind: RuleKind): Promise<{ collection: string, sets: string[] }> {
  const described = await engineFetch(`/collections/${enginePathPart(name, 'collection name')}`, { method: 'GET', apiKey: key })
  return { collection: String(described.name), sets: Array.isArray(described[kind]) ? described[kind].map(String) : [] }
}

async function listRules<T>(key: string, name: string, kind: RuleKind): Promise<T[]> {
  const { collection, sets } = await attachedSets(key, name, kind)
  if (!sets.includes(collection))
    return []
  return (await ignoreMissing(engineList(`/${kind}/${collection}/items`, { method: 'GET', apiKey: key })) ?? []) as T[]
}

const turns = new Map<string, Promise<unknown>>()

/**
 * Run `work` after any other under the same name. A collection's first rule
 * makes its set, and two at once would each make one, the later without the
 * other's rule. The dashboard's API is one process, so this is enough.
 */
async function inTurn<T>(name: string, work: () => Promise<T>): Promise<T> {
  const mine = (turns.get(name) ?? Promise.resolve()).then(work, work)
  turns.set(name, mine)
  try {
    return await mine
  }
  finally {
    if (turns.get(name) === mine)
      turns.delete(name)
  }
}

/** Write a collection's whole set, and point the collection at it. */
async function putSet(key: string, collection: string, kind: RuleKind, sets: string[], items: Array<{ id: string }>): Promise<void> {
  await engineFetch(`/${kind}/${collection}`, { method: 'PUT', apiKey: key, body: JSON.stringify({ items }) })
  // Beside any set the customer attached through the API, never instead of it.
  if (!sets.includes(collection))
    await engineFetch(`/collections/${collection}`, { method: 'PATCH', apiKey: key, body: JSON.stringify({ [kind]: [...sets, collection] }) })
}

async function putRule(key: string, name: string, kind: RuleKind, rule: { id: string }): Promise<void> {
  const put = (collection: string) => engineFetch(`/${kind}/${collection}/items/${enginePathPart(rule.id, 'rule id')}`, { method: 'PUT', apiKey: key, body: JSON.stringify(rule) })
  const { collection, sets } = await attachedSets(key, name, kind)
  if (sets.includes(collection) && await ignoreMissing(put(collection)) !== null)
    return
  await inTurn(`${key}/${kind}/${collection}`, async () => {
    // Asked again: the one before may have made the set.
    const { sets } = await attachedSets(key, collection, kind)
    if (sets.includes(collection) && await ignoreMissing(put(collection)) !== null)
      return
    // A set the collection does not use is left from an earlier one of this
    // name, dropped through the API. It starts over, rather than come back.
    await putSet(key, collection, kind, sets, [rule])
  })
}

async function deleteRule(key: string, name: string, kind: RuleKind, id: string): Promise<void> {
  const { collection } = await attachedSets(key, name, kind)
  await engineFetch(`/${kind}/${collection}/items/${enginePathPart(id, 'rule id')}`, { method: 'DELETE', apiKey: key })
}

/** Both lists, where a rule in `added` takes the place of the one with its id. */
function mergeRules<T extends { id: string }>(before: T[], added: T[]): T[] {
  const ids = new Set(added.map(rule => rule.id))
  const merged = [...before.filter(rule => !ids.has(rule.id)), ...added]
  if (merged.length > MAX_RULES)
    throw new HttpError(422, `A collection holds at most ${MAX_RULES.toLocaleString('en-US')} rules of each kind.`)
  return merged
}

/** A synonym rule as the engine takes it, or a 422. */
function checkedSynonym(rule: SynonymRule): SynonymRule {
  const root = typeof rule.root === 'string' ? rule.root.trim() : ''
  const synonyms = Array.isArray(rule.synonyms) ? rule.synonyms.map(word => String(word).trim()).filter(Boolean) : []
  if (typeof rule.id !== 'string' || !rule.id || !synonyms.length)
    throw new HttpError(422, 'A synonym rule requires an id and at least one synonym term.')
  if (!root && synonyms.length < 2)
    throw new HttpError(422, 'Multi-way synonym rules require at least two terms (or specify a `root` term for one-way synonyms).')
  if (synonyms.length > MAX_RULE_ITEMS || [root, ...synonyms].some(word => word.length > MAX_TERM_LENGTH))
    throw new HttpError(422, `A synonym rule holds at most ${MAX_RULE_ITEMS} terms of ${MAX_TERM_LENGTH} characters each.`)
  enginePathPart(rule.id, 'rule id')
  return { id: rule.id, ...(root && { root }), synonyms }
}

/** A curation as the engine takes it, or a 422. */
function checkedCuration(rule: CurationRule): CurationRule {
  const query = typeof rule.rule?.query === 'string' ? rule.rule.query.trim() : ''
  if (typeof rule.id !== 'string' || !rule.id || !query)
    throw new HttpError(422, 'A curation rule requires an id and a rule query.')
  if (query.length > MAX_TERM_LENGTH)
    throw new HttpError(422, `The query of a curation rule has at most ${MAX_TERM_LENGTH} characters.`)
  const { includes = [], excludes = [] } = rule
  for (const list of [includes, excludes]) {
    if (!Array.isArray(list) || list.length > MAX_RULE_ITEMS)
      throw new HttpError(422, `A curation rule pins or hides at most ${MAX_RULE_ITEMS} documents each.`)
    if (!list.every(item => item && typeof item === 'object' && typeof item.id === 'string' && item.id))
      throw new HttpError(422, 'Each document a curation rule pins or hides needs its `id`, as text.')
  }
  if (!includes.every(item => Number.isInteger(item.position) && item.position >= 1))
    throw new HttpError(422, 'Each pinned document needs a `position`, from 1.')
  enginePathPart(rule.id, 'rule id')
  return {
    id: rule.id,
    rule: { query, match: rule.rule.match === 'contains' ? 'contains' : 'exact' },
    ...(includes.length > 0 && { includes: includes.map(({ id, position }) => ({ id, position })) }),
    ...(excludes.length > 0 && { excludes: excludes.map(({ id }) => ({ id })) }),
  }
}

export async function listSynonyms(project: PoolProject, collection: string): Promise<SynonymRule[]> {
  const { namespace, key } = await projectEngineKey(project)
  return isLivePool() ? await listRules(key, collection, 'synonym_sets') : [...memCollection(namespace, collection).synonyms.values()]
}

export async function upsertSynonym(project: PoolProject, collection: string, input: SynonymRule): Promise<SynonymRule> {
  const rule = checkedSynonym(input)
  const { namespace, key } = await projectEngineKey(project)
  if (isLivePool())
    await putRule(key, collection, 'synonym_sets', rule)
  else
    memCollection(namespace, collection).synonyms.set(rule.id, rule)
  return rule
}

export async function deleteSynonym(project: PoolProject, collection: string, id: string): Promise<{ id: string }> {
  const { namespace, key } = await projectEngineKey(project)
  if (isLivePool())
    await deleteRule(key, collection, 'synonym_sets', id)
  else if (!memCollection(namespace, collection).synonyms.delete(id))
    throw new HttpError(404, `Synonym rule "${id}" not found.`)
  return { id }
}

export async function listCurations(project: PoolProject, collection: string): Promise<CurationRule[]> {
  const { namespace, key } = await projectEngineKey(project)
  return isLivePool() ? await listRules(key, collection, 'curation_sets') : [...memCollection(namespace, collection).curations.values()]
}

export async function upsertCuration(project: PoolProject, collection: string, input: CurationRule): Promise<CurationRule> {
  const rule = checkedCuration(input)
  const { namespace, key } = await projectEngineKey(project)
  if (isLivePool())
    await putRule(key, collection, 'curation_sets', rule)
  else
    memCollection(namespace, collection).curations.set(rule.id, rule)
  return rule
}

export async function deleteCuration(project: PoolProject, collection: string, id: string): Promise<{ id: string }> {
  const { namespace, key } = await projectEngineKey(project)
  if (isLivePool())
    await deleteRule(key, collection, 'curation_sets', id)
  else if (!memCollection(namespace, collection).curations.delete(id))
    throw new HttpError(404, `Curation rule "${id}" not found.`)
  return { id }
}

export interface CollectionRules { synonyms: SynonymRule[], curations: CurationRule[] }

/** Which rule of a list is wrong, in front of what is wrong with it. */
function checkedAll<T>(rules: T[], what: string, check: (rule: T) => T): T[] {
  return rules.map((rule, index) => {
    try {
      return check(rule ?? {} as T)
    }
    catch (error) {
      throw error instanceof HttpError ? new HttpError(error.status, `${what} ${index + 1}: ${error.message}`) : error
    }
  })
}

/**
 * Add many rules at once, each in place of the one with its id. All are
 * checked first, so a file with one bad rule changes nothing.
 */
export async function importRules(project: PoolProject, collection: string, input: CollectionRules): Promise<{ synonyms: number, curations: number }> {
  const synonyms = checkedAll(input.synonyms, 'Synonym', checkedSynonym)
  const curations = checkedAll(input.curations, 'Curation', checkedCuration)
  const { namespace, key } = await projectEngineKey(project)
  if (isLivePool()) {
    for (const [kind, rules] of [['synonym_sets', synonyms], ['curation_sets', curations]] as const) {
      const { collection: name } = await attachedSets(key, collection, kind)
      if (rules.length === 0)
        continue
      await inTurn(`${key}/${kind}/${name}`, async () => {
        const { sets } = await attachedSets(key, name, kind)
        const before = sets.includes(name) ? await listRules<{ id: string }>(key, name, kind) : []
        await putSet(key, name, kind, sets, mergeRules<{ id: string }>(before, rules))
      })
    }
  }
  else {
    const held = memCollection(namespace, collection)
    const merged = { synonyms: mergeRules([...held.synonyms.values()], synonyms), curations: mergeRules([...held.curations.values()], curations) }
    held.synonyms = new Map(merged.synonyms.map(rule => [rule.id, rule]))
    held.curations = new Map(merged.curations.map(rule => [rule.id, rule]))
  }
  return { synonyms: synonyms.length, curations: curations.length }
}
