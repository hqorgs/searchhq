import { Action } from '@stacksjs/actions/runtime'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { auditSearch } from '../../Support/audit'
import { findTeamProject } from '../../Support/projects'
import { importRules } from '../../Support/zigSearchPool'

export default new Action({
  name: 'ImportRulesAction',
  description: 'Add many synonym and curation rules to a collection at once',
  method: 'POST',

  async handle(request) {
    const project = await findTeamProject(request, String(request.getParam('project')))
    if (project.archivedAt)
      throw new HttpError(409, 'Archived projects cannot modify rules.')
    const collection = String(request.getParam('collection'))
    const synonyms = request.get('synonyms') ?? []
    const curations = request.get('curations') ?? []
    if (!Array.isArray(synonyms) || !Array.isArray(curations) || synonyms.length + curations.length === 0)
      throw new HttpError(422, 'Send a list of `synonyms`, of `curations`, or both.')
    const imported = await importRules(project, collection, { synonyms, curations })
    await auditSearch('rules.imported', project, collection, imported)
    return response.json({ data: imported })
  },
})
