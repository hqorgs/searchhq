import { schedule } from '@stacksjs/scheduler'

/**
 * **Scheduler**
 *
 * Define your scheduled tasks here. Jobs, actions, and shell commands
 * can all be scheduled with a fluent, expressive API.
 *
 * @see https://docs.stacksjs.com/scheduling
 */
export default function (): void {
  // Bill the searches customers' apps ran straight against the shared pool
  // (app/Billing/usage-sync.ts). Only runs where a scheduler process does.
  schedule.job('SyncPoolUsage').everyFiveMinutes()
  // One invoice for every month that has ended, visited or not. Stripe takes a
  // month's usage for about an hour after it, so neither of these can wait long.
  schedule.job('CloseBillingPeriods').everyFiveMinutes()
  schedule.job('ReportStripeUsage').everyFiveMinutes()
  // Finish the namespaces of projects made while the engine was down, and give
  // every namespace the quotas of its team's plan.
  schedule.job('ProvisionPendingNamespaces').everyFiveMinutes()
  // End rotated keys on time, and revocations the engine missed.
  schedule.job('ReconcileEngineKeys').everyMinute()
  // Warn teams 14 and 3 days before an API key expires.
  schedule.job('AnnounceExpiringKeys').hourly()
  // Have the engine erase the documents of deleted projects.
  schedule.job('PurgeNamespaces').everyMinute()
  // Send new audit entries to the webhooks teams asked for.
  schedule.job('DispatchAuditWebhooks').everyMinute()
  // The history on the status page.
  schedule.job('RecordServiceHealth').everyMinute()
}

