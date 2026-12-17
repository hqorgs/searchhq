import { Action } from '@stacksjs/actions/runtime'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { findTeamProject } from '../../Support/projects'
import { createCollection } from '../../Support/zigSearchPool'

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
    const columns = Array.isArray(request.get('columns')) ? request.get('columns') : []
    const vectors = Array.isArray(request.get('vectors')) ? request.get('vectors') : []

    const created = await createCollection(project, { name, id, fields, columns, vectors })
    return response.json({ data: created }, 201)
  },
})
