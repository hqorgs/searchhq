import { Action } from '@stacksjs/actions/runtime'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { auditSearch } from '../../Support/audit'
import { findTeamProject } from '../../Support/projects'
import { changeSchema } from '../../Support/zigSearchPool'

export default new Action({
  name: 'ChangeCollectionAction',
  description: 'Change the text fields and columns of a collection, keeping its documents',
  method: 'PATCH',

  async handle(request) {
    const project = await findTeamProject(request, String(request.getParam('project')))
    if (project.archivedAt)
      throw new HttpError(409, 'Archived projects cannot change collections.')
    const collection = String(request.getParam('collection'))
    const [fields, columns] = [request.get('fields'), request.get('columns')]
    // Both, since what is left out would otherwise be dropped by mistake.
    if (!Array.isArray(fields) || !Array.isArray(columns) || !columns.every(column => column && typeof column === 'object'))
      throw new HttpError(422, 'Send the whole of `fields` and `columns`, as the collection is to have them.')
    const changed = await changeSchema(project, collection, {
      fields: fields.map(field => String(field).trim()).filter(Boolean),
      columns: columns.map(column => ({ name: String(column.name ?? '').trim(), type: column.type })),
    })
    await auditSearch('collection.changed', project, collection)
    return response.json({ data: { name: collection, ...changed } })
  },
})
