import type { CollectionSchemaInput } from '../../Support/pool/types'
import { Action } from '@stacksjs/actions/runtime'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { auditSearch } from '../../Support/audit'
import { findTeamProject } from '../../Support/projects'
import { createCollection, validateStemLanguage } from '../../Support/zigSearchPool'

export default new Action({
  name: 'CreateCollectionAction',
  description: 'Create a search collection with schema fields, columns, and optional vector fields',
  method: 'POST',

  async handle(request) {
    const project = await findTeamProject(request, String(request.getParam('project')))
    if (project.archivedAt)
      throw new HttpError(409, 'Archived projects cannot create collections.')

    const name = String(request.get('name') ?? '').trim()
    const id = String(request.get('id') ?? 'id').trim() || 'id'
    const rawFields = request.get('fields')
    const fields = Array.isArray(rawFields)
      ? rawFields.map(String).map(s => s.trim()).filter(Boolean)
      : String(rawFields ?? '').split(',').map(s => s.trim()).filter(Boolean)
    // createCollection checks every column and vector field before it creates anything.
    const rawColumns = request.get('columns')
    const columns: CollectionSchemaInput['columns'] = Array.isArray(rawColumns) ? rawColumns : []
    const rawVectors = request.get('vectors')
    const vectors: CollectionSchemaInput['vectors'] = Array.isArray(rawVectors) ? rawVectors : []
    const rawText = request.get('text') as { stem?: unknown } | undefined
    const stem = validateStemLanguage(request.get('stem') ?? rawText?.stem)

    const created = await createCollection(project, { name, id, fields, stem, columns, vectors })
    await auditSearch('collection.created', project, name)
    return response.json({ data: { ...created, stem } }, 201)
  },
})
