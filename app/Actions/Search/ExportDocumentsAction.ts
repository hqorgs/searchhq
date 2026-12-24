import { Action } from '@stacksjs/actions/runtime'
import { auditSearch } from '../../Support/audit'
import { findTeamProject } from '../../Support/projects'
import { exportDocuments } from '../../Support/zigSearchPool'

export default new Action({
  name: 'ExportDocumentsAction',
  description: 'Download every document in a collection, one JSON object a line',
  method: 'GET',

  async handle(request) {
    const project = await findTeamProject(request, String(request.getParam('project')))
    const collection = String(request.getParam('collection') ?? '')
    const documents = await exportDocuments(project, collection)
    await auditSearch('collection.exported', project, collection)
    return new Response(documents, {
      headers: {
        'Content-Type': 'application/x-ndjson; charset=utf-8',
        'Content-Disposition': `attachment; filename="${collection.replace(/[^\w-]/g, '_')}.ndjson"`,
        'Cache-Control': 'private, no-store',
      },
    })
  },
})
