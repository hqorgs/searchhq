import type { KeyType } from '../../Support/apiKeys'
import { Action } from '@stacksjs/actions/runtime'
import { createApiKey } from '@stacksjs/auth'
import { config } from '@stacksjs/config'
import { HttpError } from '@stacksjs/error-handling'
import { response } from '@stacksjs/router'
import { schema } from '@stacksjs/validation/runtime'
import { activeKeyCount, checkKeyRules, KEY_TYPES, kindFor, originsFor, presentKey, projectOwner, scopesFor, stringList } from '../../Support/apiKeys'
import { auditKey } from '../../Support/audit'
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
    const project = await findTeamProject(request, String(request.getParam('project')))
    if (project.archivedAt)
      throw new HttpError(409, 'The project is archived.')
    const owner = projectOwner(project.id as number)
    const max = config.searchhq.keys.maxPerProject
    if (await activeKeyCount(project.id as number) >= max)
      throw new HttpError(409, `A project can have at most ${max} active keys; revoke one first.`)

    const rules = checkKeyRules({
      type: String(request.get('type')) as KeyType,
      actions: stringList(request.get('actions')),
      collections: stringList(request.get('collections')),
      allowedOrigins: stringList(request.get('allowed_origins')),
      allowedIps: stringList(request.get('allowed_ips')),
    })
    const expires = request.get('expires_at') ? new Date(String(request.get('expires_at'))) : null
    if (expires && (Number.isNaN(expires.getTime()) || expires.getTime() <= Date.now()))
      throw new HttpError(422, 'expires_at must be a date in the future.')

    const { plaintext, key } = await createApiKey({
      owner,
      name: String(request.get('name')).trim(),
      kind: kindFor(rules.type),
      scopes: scopesFor(rules),
      allowedOrigins: originsFor(rules),
      allowedIps: rules.allowedIps,
      expiresAt: expires,
    })
    await auditKey('created', project, key, { properties: { actions: rules.actions, collections: rules.collections } })
    return response.json({ data: { ...presentKey(key), key: plaintext } }, 201)
  },
})
