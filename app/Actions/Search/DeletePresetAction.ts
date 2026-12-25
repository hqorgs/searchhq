import { Action } from '@stacksjs/actions/runtime'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { auditSearch } from '../../Support/audit'
import { findTeamProject } from '../../Support/projects'
import { deletePreset } from '../../Support/zigSearchPool'

export default new Action({
  name: 'DeletePresetAction',
  description: 'Delete a search preset',
  method: 'DELETE',

  async handle(request) {
    const project = await findTeamProject(request, String(request.getParam('project')))
    if (project.archivedAt)
      throw new HttpError(409, 'Archived projects cannot modify presets.')
    const deleted = await deletePreset(project, String(request.getParam('preset')))
    await auditSearch('preset.deleted', project, null, { preset: deleted.name })
    return response.json({ data: deleted })
  },
})
