import type { PoolProject } from './namespaces'
import type { CollectionSchemaInput } from './types'
import { HttpError } from '@stacksjs/error-handling'
import { createCollection, deleteCollection, exportDocuments, upsertDocuments } from './collections'
import { memCollection } from './memory'
import { getNamespaceUsage, projectEngineKey } from './namespaces'
import { importRules, listCurations, listSynonyms } from './rules'
import { engineCount, engineFetch, enginePathPart, isLivePool } from './runtime'
import { validateStemLanguage } from './stemming'

/** Larger ones would hold up the jobs behind this one, and are moved with an export and an import. */
const MAX_COPY_DOCUMENTS = 200_000
const COPY_BATCH_DOCUMENTS = 2000
const COPY_BATCH_BYTES = 8 * 1024 * 1024

/** Everything needed to make the same collection again, and how many documents it has. */
async function describe(project: PoolProject, name: string): Promise<{ schema: Omit<CollectionSchemaInput, 'name'>, documents: number }> {
  const { namespace, key } = await projectEngineKey(project)
  if (!isLivePool()) {
    const { schema: { name: _, ...schema }, docs } = memCollection(namespace, name)
    return { schema, documents: docs.size }
  }
  const found = await engineFetch(`/v1/collections/${enginePathPart(name, 'collection name')}`, { method: 'GET', apiKey: key }) as Record<string, any>
  // `rules` is the version of the engine's word splitting, which a new collection gets by itself.
  const { rules: _, ...text } = found.text ?? {}
  return {
    schema: { id: found.id, fields: found.fields, columns: found.columns ?? [], vectors: found.vectors ?? [], stem: validateStemLanguage(text.stem), text },
    documents: engineCount(found.documents),
  }
}

/**
 * Make an empty copy of a collection, in the same project or another: its
 * fields, columns, vectors, language and rules. `copyDocuments` fills it.
 */
export async function startCopy(from: PoolProject, name: string, to: PoolProject, target: string): Promise<{ name: string, documents: number }> {
  const { schema, documents } = await describe(from, name)
  if (documents > MAX_COPY_DOCUMENTS)
    throw new HttpError(422, `A collection of more than ${MAX_COPY_DOCUMENTS.toLocaleString('en-US')} documents cannot be copied here. Export it, and import the file into the new one.`)
  const room = await getNamespaceUsage(to)
  if (room.max_documents > 0 && room.documents + documents > room.max_documents)
    throw new HttpError(402, `The copy needs room for ${documents.toLocaleString('en-US')} documents, and the plan's limit leaves ${Math.max(0, room.max_documents - room.documents).toLocaleString('en-US')}.`)
  const rules = { synonyms: await listSynonyms(from, name), curations: await listCurations(from, name) }
  await createCollection(to, { ...schema, name: target })
  try {
    await importRules(to, target, rules)
  }
  catch (error) {
    // Half a copy would only be in the way of the next try.
    await deleteCollection(to, target)
    throw error
  }
  return { name: target, documents }
}

/** Copy every document. Doing it again replaces each with itself, so a copy that stopped can start over. */
export async function copyDocuments(from: PoolProject, name: string, to: PoolProject, target: string): Promise<{ copied: number, refused: number }> {
  let batch: Array<Record<string, unknown>> = []
  let bytes = 0
  const total = { copied: 0, refused: 0 }
  const send = async (): Promise<void> => {
    const { put, refused } = await upsertDocuments(to, target, batch)
    total.copied += put
    total.refused += refused
    batch = []
    bytes = 0
  }
  for await (const line of lines(await exportDocuments(from, name))) {
    batch.push(JSON.parse(line))
    bytes += line.length
    if (batch.length >= COPY_BATCH_DOCUMENTS || bytes >= COPY_BATCH_BYTES)
      await send()
  }
  await send()
  return total
}

/** The lines of an export, read as they arrive. */
async function* lines(body: BodyInit): AsyncGenerator<string> {
  const decoder = new TextDecoder()
  let rest = ''
  for await (const chunk of new Response(body).body ?? []) {
    const parts = (rest + decoder.decode(chunk, { stream: true })).split('\n')
    rest = parts.pop()!
    yield* parts.filter(line => line.trim())
  }
  rest += decoder.decode()
  if (rest.trim())
    yield rest
}
