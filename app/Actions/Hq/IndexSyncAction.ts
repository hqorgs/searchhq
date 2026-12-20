import { Action } from '@stacksjs/actions/runtime'
import { verifyApiKey } from '@stacksjs/auth'
import { response } from '@stacksjs/router'
import Project from '../../Models/Project'
import { projectOwner } from '../../Support/apiKeys'
import { auditIndexSync } from '../../Support/audit'

/** What a key must hold to report a sync: the ingest key `buddy hq:connect` issues holds it. */
const SYNC_SCOPE = 'documents:write'

/** A deployment id: what deploy tools put there, without room for anything else. */
const DEPLOYMENT_ID = /^[\w.:-]{1,128}$/
/** A git commit, abbreviated or full (SHA-1 or SHA-256). */
const COMMIT_SHA = /^[0-9a-f]{7,64}$/i

/**
 * InfraHQ's post-deploy hook: a deploy reports that it synced its project's
 * index. The project is the one the key belongs to, never one named in the
 * body, so a key can only report for its own project. Each report is filed in
 * the team's audit log.
 */
export default new Action({
  name: 'IndexSyncAction',
  description: 'Record a post-deploy index sync for the API key\'s project',
  method: 'POST',

  async handle(request) {
    const verified = await verifyApiKey(request as unknown as Request, { scopes: [SYNC_SCOPE] })
    if (!verified.ok)
      return response.json({ ok: false, error: verified.message }, verified.status)
    if (verified.key.ownerType !== projectOwner(0).type)
      return response.json({ ok: false, error: 'This key does not belong to a project.' }, 403)

    const project = await Project.find(Number(verified.key.ownerId)) as ({ id: unknown, uuid: unknown, slug: unknown, team_id?: unknown, archivedAt?: unknown } & Record<string, any>) | null
    if (!project)
      return response.json({ ok: false, error: 'The key\'s project no longer exists.' }, 404)
    if (project.archivedAt)
      return response.json({ ok: false, error: 'The project is archived.' }, 409)

    const deploymentId = request.get('deploymentId') == null || request.get('deploymentId') === '' ? null : String(request.get('deploymentId'))
    const commitSha = request.get('commitSha') == null || request.get('commitSha') === '' ? null : String(request.get('commitSha'))
    if (deploymentId !== null && !DEPLOYMENT_ID.test(deploymentId))
      return response.json({ ok: false, error: 'deploymentId must be 1 to 128 letters, digits, ".", ":", "_" or "-".' }, 422)
    if (commitSha !== null && !COMMIT_SHA.test(commitSha))
      return response.json({ ok: false, error: 'commitSha must be a hexadecimal git commit of 7 to 64 characters.' }, 422)

    const sync = { id: `sync_${crypto.randomUUID()}`, deploymentId, commitSha }
    await auditIndexSync(project, verified.key, sync)
    return response.json({ ok: true, id: sync.id, project: project.uuid, syncedAt: new Date().toISOString() }, 201)
  },
})
