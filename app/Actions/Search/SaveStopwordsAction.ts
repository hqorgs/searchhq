import { Action } from '@stacksjs/actions/runtime'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { auditSearch } from '../../Support/audit'
import { findTeamProject } from '../../Support/projects'
import { putStopwords } from '../../Support/zigSearchPool'

export default new Action({
  name: 'SaveStopwordsAction',
  description: 'Create or replace a stopword set',
  method: 'PUT',

  async handle(request) {
    const project = await findTeamProject(request, String(request.getParam('project')))
    if (project.archivedAt)
      throw new HttpError(409, 'Archived projects cannot modify stopwords.')
    const words = request.get('stopwords')
    if (!Array.isArray(words))
      throw new HttpError(422, '`stopwords` must be a list of words.')
    const saved = await putStopwords(project, String(request.getParam('set')), words.map(String), String(request.get('locale') ?? ''))
    await auditSearch('stopwords.saved', project, null, { set: saved.id })
    return response.json({ data: saved })
  },
})
