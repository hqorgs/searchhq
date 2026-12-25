import type { PoolProject } from './namespaces'
import type { CollectionAlias, SearchPreset, StopwordSet } from './types'
import { HttpError } from '@stacksjs/error-handling'
import { getMemNamespace } from './memory'
import { projectEngineKey } from './namespaces'
import { engineFetch, enginePathPart, isLivePool } from './runtime'

/**
 * What a project has beside its collections: aliases, which both of the
 * engine's own APIs follow, and the presets and stopwords of its Typesense API.
 */

/** The engine's rule for the names of aliases, presets and stopword sets. */
const SETTING_NAME = /^[\w-]{1,64}$/

function checkedName(name: string, what: string): string {
  if (!SETTING_NAME.test(name))
    throw new HttpError(422, `The name of ${what} is 1 to 64 letters, digits, "_" or "-".`)
  return name
}

const byName = (a: string, b: string): number => a < b ? -1 : 1

export async function listAliases(project: PoolProject): Promise<CollectionAlias[]> {
  const { namespace, key } = await projectEngineKey(project)
  const aliases = isLivePool()
    ? (await engineFetch('/v1/aliases', { method: 'GET', apiKey: key })).aliases as CollectionAlias[] ?? []
    : [...getMemNamespace(namespace).aliases].map(([alias, collection]) => ({ alias, collection }))
  return aliases.sort((a, b) => byName(a.alias, b.alias))
}

/** Point an alias at a collection, at once and for every request after it. */
export async function putAlias(project: PoolProject, alias: string, collection: string): Promise<CollectionAlias> {
  checkedName(alias, 'an alias')
  const { namespace, key } = await projectEngineKey(project)
  if (isLivePool()) {
    await engineFetch(`/v1/aliases/${alias}`, { method: 'PUT', apiKey: key, body: JSON.stringify({ collection }) })
  }
  else {
    const ns = getMemNamespace(namespace)
    if (ns.collections.has(alias))
      throw new HttpError(409, `There is a collection "${alias}" already.`)
    // Never another alias, which is why this is not `memCollection`.
    if (!ns.collections.has(collection))
      throw new HttpError(404, `Collection "${collection}" not found.`)
    ns.aliases.set(alias, collection)
  }
  return { alias, collection }
}

export async function deleteAlias(project: PoolProject, alias: string): Promise<{ alias: string }> {
  const { namespace, key } = await projectEngineKey(project)
  if (isLivePool())
    await engineFetch(`/v1/aliases/${enginePathPart(alias, 'alias')}`, { method: 'DELETE', apiKey: key })
  else if (!getMemNamespace(namespace).aliases.delete(alias))
    throw new HttpError(404, `Alias "${alias}" not found.`)
  return { alias }
}

export async function listPresets(project: PoolProject): Promise<SearchPreset[]> {
  const { namespace, key } = await projectEngineKey(project)
  const presets = isLivePool()
    ? (await engineFetch('/presets', { method: 'GET', apiKey: key })).presets as SearchPreset[] ?? []
    : [...getMemNamespace(namespace).presets].map(([name, value]) => ({ name, value }))
  return presets.sort((a, b) => byName(a.name, b.name))
}

const MAX_PRESET_BYTES = 16 * 1024

/** The engine stores any value and then ignores what it cannot use, so a mistake is caught here. */
function checkedPreset(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length === 0)
    throw new HttpError(422, 'A preset is a JSON object of search parameters, like {"query_by": "title"}.')
  for (const [name, held] of Object.entries(value)) {
    if (name === 'searches' ? !Array.isArray(held) : !['string', 'number', 'boolean'].includes(typeof held))
      throw new HttpError(422, `"${name}" must be ${name === 'searches' ? 'a list of searches' : 'text, a number, true or false'}.`)
  }
  if (Buffer.byteLength(JSON.stringify(value)) > MAX_PRESET_BYTES)
    throw new HttpError(422, 'A preset is at most 16 KB.')
  return value as Record<string, unknown>
}

export async function putPreset(project: PoolProject, name: string, input: unknown): Promise<SearchPreset> {
  checkedName(name, 'a preset')
  const value = checkedPreset(input)
  const { namespace, key } = await projectEngineKey(project)
  if (isLivePool())
    await engineFetch(`/presets/${name}`, { method: 'PUT', apiKey: key, body: JSON.stringify({ value }) })
  else
    getMemNamespace(namespace).presets.set(name, value)
  return { name, value }
}

export async function deletePreset(project: PoolProject, name: string): Promise<{ name: string }> {
  const { namespace, key } = await projectEngineKey(project)
  if (isLivePool())
    await engineFetch(`/presets/${enginePathPart(name, 'preset')}`, { method: 'DELETE', apiKey: key })
  else if (!getMemNamespace(namespace).presets.delete(name))
    throw new HttpError(404, `Preset "${name}" not found.`)
  return { name }
}

export async function listStopwords(project: PoolProject): Promise<StopwordSet[]> {
  const { namespace, key } = await projectEngineKey(project)
  const sets = isLivePool()
    ? (await engineFetch('/stopwords', { method: 'GET', apiKey: key })).stopwords as StopwordSet[] ?? []
    : [...getMemNamespace(namespace).stopwords.values()]
  return [...sets].sort((a, b) => byName(a.id, b.id))
}

const MAX_STOPWORDS = 1000

export async function putStopwords(project: PoolProject, id: string, input: string[], locale = ''): Promise<StopwordSet> {
  checkedName(id, 'a stopword set')
  const stopwords = [...new Set(input.map(word => word.trim()).filter(Boolean))]
  if (stopwords.length === 0 || stopwords.length > MAX_STOPWORDS || stopwords.some(word => word.length > 100))
    throw new HttpError(422, `A stopword set holds 1 to ${MAX_STOPWORDS.toLocaleString('en-US')} words of at most 100 characters.`)
  if (!/^(?:[a-z]{2,3})?$/.test(locale))
    throw new HttpError(422, 'A language is a code of two or three letters, like "en".')
  const set: StopwordSet = { id, ...(locale && { locale }), stopwords }
  const { namespace, key } = await projectEngineKey(project)
  if (isLivePool())
    await engineFetch(`/stopwords/${id}`, { method: 'PUT', apiKey: key, body: JSON.stringify({ stopwords, ...(locale && { locale }) }) })
  else
    getMemNamespace(namespace).stopwords.set(id, set)
  return set
}

export async function deleteStopwords(project: PoolProject, id: string): Promise<{ id: string }> {
  const { namespace, key } = await projectEngineKey(project)
  if (isLivePool())
    await engineFetch(`/stopwords/${enginePathPart(id, 'stopword set')}`, { method: 'DELETE', apiKey: key })
  else if (!getMemNamespace(namespace).stopwords.delete(id))
    throw new HttpError(404, `Stopword set "${id}" not found.`)
  return { id }
}
