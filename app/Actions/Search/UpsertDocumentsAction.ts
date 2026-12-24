import { Action } from '@stacksjs/actions/runtime'
import { HttpError } from '@stacksjs/error-handling'
import { findTeamProject } from '../../Support/projects'
import { upsertDocuments } from '../../Support/zigSearchPool'

const MAX_BATCH_DOCUMENTS = 10_000

export default new Action({
  name: 'UpsertDocumentsAction',
  description: 'Index or update one or more JSON documents in a collection',
  method: 'POST',

  async handle(request) {
    const project = await findTeamProject(request, String(request.getParam('project')))
    if (project.archivedAt)
      throw new HttpError(409, 'Archived projects cannot index documents.')
    const collection = String(request.getParam('collection') ?? '')
    const raw = request.get('documents') ?? request.get('document')
    const documents = Array.isArray(raw) ? raw : raw && typeof raw === 'object' ? [raw] : []
    if (!documents.length)
      throw new HttpError(422, 'Provide a `documents` array (or `document` object) to index.')
    if (documents.length > MAX_BATCH_DOCUMENTS)
      throw new HttpError(422, `A single batch may contain at most ${MAX_BATCH_DOCUMENTS.toLocaleString('en-US')} documents.`)
    for (const doc of documents) {
      if (!doc || typeof doc !== 'object' || Array.isArray(doc))
        throw new HttpError(422, 'Every item in `documents` must be a JSON object.')
    }
    const result = await upsertDocuments(project, collection, documents as Array<Record<string, unknown>>)
    // Some stored and some not is a 207, none a 422: a script that only looks at
    // the status must not take either for a success. The body says which and why.
    const kept = result.failed + result.refused === 0
    return Response.json({ data: result }, { status: kept ? 200 : result.put > 0 ? 207 : 422 })
  },
})
