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
  // Finish the namespaces of projects made while the engine was down.
  schedule.job('ProvisionPendingNamespaces').everyFiveMinutes()
  // End rotated keys on time, and revocations the engine missed.
  schedule.job('ReconcileEngineKeys').everyMinute()
}

