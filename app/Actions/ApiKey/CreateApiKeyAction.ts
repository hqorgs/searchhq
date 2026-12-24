import type { KeyType } from '../../Support/apiKeys'
import { Action } from '@stacksjs/actions/runtime'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { schema } from '@stacksjs/validation/runtime'
import { checkKeyRules, expiryDate, KEY_TYPES, presentKey, requireRoomForKey, stringList } from '../../Support/apiKeys'
import { auditKey } from '../../Support/audit'
import { givenName, refuseUnknownFields } from '../../Support/input'
import { issueProjectKey } from '../../Support/projectKeys'
import { findTeamProject } from '../../Support/projects'

/**
 * Create an API key for a project of the current team: `type` is `admin`,
 * `search` or `scoped` (app/Support/apiKeys.ts). The full key is in this
 * response only; afterwards only its hint is shown.
 */
export default new Action({
  name: 'CreateApiKeyAction',
  description: 'Create an API key for a project',
  method: 'POST',

  validations: {
    name: { rule: schema.string().required().min(1).max(100), message: 'A key needs a name of at most 100 characters.' },
    type: { rule: schema.enum([...KEY_TYPES]).required(), message: `type must be one of ${KEY_TYPES.join(', ')}.` },
  },

  async handle(request) {
    refuseUnknownFields(request, ['name', 'type', 'actions', 'collections', 'allowed_origins', 'allowed_ips', 'expires_at'])
    const project = await findTeamProject(request, String(request.getParam('project')))
    if (project.archivedAt)
      throw new HttpError(409, 'The project is archived.')
    await requireRoomForKey(Number(project.id))

    const rules = checkKeyRules({
      type: String(request.get('type')) as KeyType,
      actions: stringList(request.get('actions')),
      collections: stringList(request.get('collections')),
      allowedOrigins: stringList(request.get('allowed_origins')),
      allowedIps: stringList(request.get('allowed_ips')),
    })
    const name = givenName(request.get('name'), 'A key needs a name of at most 100 characters.')

    const { plaintext, key } = await issueProjectKey(project, { name, rules, expiresAt: expiryDate(request.get('expires_at')) })
    await auditKey('created', project, key, { properties: { actions: rules.actions, collections: rules.collections } })
    return response.json({ data: { ...presentKey(key), key: plaintext } }, 201)
  },
})
