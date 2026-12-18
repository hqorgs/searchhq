import { Action } from '@stacksjs/actions/runtime'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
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
    return response.json({ data: result }, 200)
  },
})
