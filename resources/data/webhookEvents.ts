/** What a team can have posted to its webhooks: declared for the framework in config/notification.ts. */
export const webhookEvents = {
  'audit.entry': { label: 'Audit entries', description: 'Something changed in the team: a key, a project, a member, the plan or a setting.' },
  'usage.limit': { label: 'Search limit', description: 'The team has used 80% or 100% of its searches or its spend cap.' },
  'documents.limit': { label: 'Document limit', description: 'A project holds 80% or 100% of the documents the plan allows.' },
  'invoice.closed': { label: 'Invoices', description: 'A month has closed into an invoice.' },
} as const

export type WebhookEvent = keyof typeof webhookEvents
export const WEBHOOK_EVENTS = Object.keys(webhookEvents) as WebhookEvent[]
