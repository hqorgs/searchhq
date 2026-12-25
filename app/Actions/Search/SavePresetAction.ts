import { Action } from '@stacksjs/actions/runtime'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { auditSearch } from '../../Support/audit'
import { findTeamProject } from '../../Support/projects'
import { putPreset } from '../../Support/zigSearchPool'

export default new Action({
  name: 'SavePresetAction',
  description: 'Create or replace a search preset',
  method: 'PUT',

  async handle(request) {
    const project = await findTeamProject(request, String(request.getParam('project')))
    if (project.archivedAt)
      throw new HttpError(409, 'Archived projects cannot modify presets.')
    const saved = await putPreset(project, String(request.getParam('preset')), request.get('value'))
    await auditSearch('preset.saved', project, null, { preset: saved.name })
    return response.json({ data: saved })
  },
})
