import type { TeamAuthRequest } from '@stacksjs/auth'
import { Action } from '@stacksjs/actions/runtime'
import { logActivity } from '@stacksjs/orm'
import { auditLogCsv } from '../../Audit/log'
import { requireTeamId } from '../../Support/projects'

/** `GET /api/audit-log/export`: every entry the audit page's filters match, as CSV. */
export default new Action({
  name: 'ExportAuditLogAction',
  description: 'Download the team\'s audit log as CSV',
  method: 'GET',

  async handle(request) {
    const teamId = await requireTeamId(request as unknown as TeamAuthRequest)
    const csv = await auditLogCsv(teamId, {
      actor: request.get('actor'),
      action: request.get('action'),
      target: request.get('target'),
      from: request.get('from'),
      to: request.get('to'),
    })
    await logActivity({
      type: 'team.audit_log_exported',
      description: 'Downloaded the audit log',
      subject: { type: 'Team', id: teamId },
      teamId,
      properties: Object.fromEntries(['actor', 'action', 'target', 'from', 'to'].map(filter => [filter, request.get(filter)]).filter(([, value]) => value)),
    })
    return new Response(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="searchhq-audit-log-${new Date().toISOString().slice(0, 10)}.csv"`,
        'Cache-Control': 'private, no-store',
      },
    })
  },
})
