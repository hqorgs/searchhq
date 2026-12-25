import type { PoolProject } from './namespaces'
import type { ColumnType, SchemaChange } from './types'
import { HttpError } from '@stacksjs/error-handling'
import { typesenseFilter } from './filters'
import { getMemNamespace, memCollection } from './memory'
import { projectEngineKey } from './namespaces'
import { ENGINE_REBUILD_TIMEOUT_MS, engineCount, engineFetch, enginePathPart, isLivePool } from './runtime'

/** Changing a collection that has documents: its fields and columns, and many documents at once. */

export const FIELD_NAME = /^[a-z_][\w.-]{0,63}$/i
export const COLUMN_TYPES: readonly ColumnType[] = ['int', 'float', 'keyword', 'geo']

/** What the Typesense API, the engine's way to change a collection, calls each type. */
const TYPESENSE_TYPES: Record<ColumnType, string> = { int: 'int64', float: 'float', keyword: 'string', geo: 'geopoint' }

interface Schema { id: string, fields: string[], columns: Array<{ name: string, type: string }>, vectors?: Array<{ name: string }> }
type FieldChange = { name: string, drop: true } | { name: string, type: string, facet?: true, optional: true }

/**
 * Make a collection's text fields and columns what `wanted` says. The engine
 * indexes the documents it has again, all from what they already hold, so
 * nothing has to be sent a second time.
 *
 * It has one entry for each name, so a keyword column added this way is also
 * searched as text. A collection made with a keyword that is not keeps that,
 * as long as the entry itself stays the same.
 */
export async function changeSchema(project: PoolProject, name: string, wanted: SchemaChange): Promise<{ fields: string[], columns: Array<{ name: string, type: string }> }> {
  const { namespace, key } = await projectEngineKey(project)
  const path = `/collections/${enginePathPart(name, 'collection name')}`
  const read = async (): Promise<Schema> => {
    if (!isLivePool()) {
      const { schema } = memCollection(namespace, name)
      return { id: schema.id ?? 'id', fields: schema.fields, columns: schema.columns ?? [], vectors: schema.vectors }
    }
    return await engineFetch(`/v1${path}`, { method: 'GET', apiKey: key }) as unknown as Schema
  }
  const before = await read()
  const changes = fieldChanges(before, wanted)
  if (changes.length === 0)
    return { fields: before.fields, columns: before.columns }
  if (isLivePool()) {
    await engineFetch(path, { method: 'PATCH', apiKey: key, body: JSON.stringify({ fields: changes }), signal: AbortSignal.timeout(ENGINE_REBUILD_TIMEOUT_MS) })
  }
  else {
    const { schema } = memCollection(namespace, name)
    for (const change of changes) {
      schema.fields = schema.fields.filter(field => field !== change.name)
      schema.columns = (schema.columns ?? []).filter(column => column.name !== change.name)
      if ('drop' in change)
        continue
      const type = COLUMN_TYPES.find(known => TYPESENSE_TYPES[known] === change.type)!
      if (type === 'keyword')
        schema.fields.push(change.name)
      if (type !== 'keyword' || change.facet)
        schema.columns.push({ name: change.name, type })
    }
  }
  const { fields, columns } = await read()
  return { fields, columns }
}

/** The entries to drop and add, in the engine's words. Throws a 422 for what it cannot do. */
function fieldChanges(before: Schema, wanted: SchemaChange): FieldChange[] {
  if (wanted.fields.length === 0)
    throw new HttpError(422, 'A collection needs at least one searchable text field.')
  const now = { fields: new Set(before.fields), columns: new Map(before.columns.map(column => [column.name, column.type])) }
  const next = { fields: new Set(wanted.fields), columns: new Map(wanted.columns.map(column => [column.name, column.type])) }
  if (next.columns.size !== wanted.columns.length)
    throw new HttpError(422, 'Two columns have the same name.')
  const vectors = new Set((before.vectors ?? []).map(vector => vector.name))
  const changes: FieldChange[] = []
  for (const name of new Set([...now.fields, ...now.columns.keys(), ...next.fields, ...next.columns.keys()])) {
    const type = next.columns.get(name)
    if (now.fields.has(name) === next.fields.has(name) && now.columns.get(name) === type)
      continue
    if (now.fields.has(name) || now.columns.has(name))
      changes.push({ name, drop: true })
    if (!next.fields.has(name) && !type)
      continue
    if (!FIELD_NAME.test(name))
      throw new HttpError(422, `Invalid field name "${name}". Use letters, digits, "_", "." or "-", starting with a letter or "_".`)
    if (vectors.has(name))
      throw new HttpError(422, `"${name}" holds vectors, and cannot be a text field or a column too.`)
    if (type && !COLUMN_TYPES.includes(type))
      throw new HttpError(422, `Invalid column type "${type}". Supported: ${COLUMN_TYPES.join(', ')}.`)
    if (next.fields.has(name) && type && type !== 'keyword')
      throw new HttpError(422, `"${name}" cannot be both searched as text and a column of type ${type}. Choose one.`)
    changes.push({ name, type: TYPESENSE_TYPES[type ?? 'keyword'], ...(type === 'keyword' && { facet: true as const }), optional: true })
  }
  return changes
}

/** Delete every document a filter matches, in the Typesense API's words, like `price:<10`. */
export async function deleteDocumentsWhere(project: PoolProject, name: string, filter: string): Promise<{ deleted: number }> {
  if (!filter.trim())
    throw new HttpError(422, 'Say which documents to delete with a filter, like `price:<10`.')
  const { namespace, key } = await projectEngineKey(project)
  if (isLivePool()) {
    const answer = await engineFetch(`/collections/${enginePathPart(name, 'collection name')}/documents?${new URLSearchParams({ filter_by: filter })}`, { method: 'DELETE', apiKey: key, signal: AbortSignal.timeout(ENGINE_REBUILD_TIMEOUT_MS) })
    return { deleted: engineCount(answer.num_deleted) }
  }
  const { schema, docs } = memCollection(namespace, name)
  const matches = typesenseFilter(filter, (schema.columns ?? []).map(column => column.name))
  const ids = [...docs].filter(([, document]) => matches(document)).map(([id]) => id)
  ids.forEach(id => docs.delete(id))
  getMemNamespace(namespace).documents_deleted += ids.length
  return { deleted: ids.length }
}
