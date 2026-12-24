/** What `/api/health` says, in the words the public status page uses. */
export type HealthState = 'operational' | 'degraded' | 'down' | 'unknown'

export interface ServiceRow {
  name: string
  note: string
  state: HealthState
  detail: string
}

export interface ServiceHealth {
  overall: HealthState
  headline: string
  checkedAt: string | null
  services: ServiceRow[]
}

const HEADLINES: Record<HealthState, string> = {
  operational: 'All systems operational',
  degraded: 'Search is degraded',
  down: 'SearchHQ is down',
  unknown: 'Status unknown',
}

export const HEALTH_LABELS: Record<HealthState, string> = {
  operational: 'Operational',
  degraded: 'Degraded',
  down: 'Down',
  unknown: 'Unknown',
}

const SEARCH_DETAILS: Record<string, { state: HealthState, detail: string }> = {
  ok: { state: 'operational', detail: 'The search engine answers.' },
  in_memory: { state: 'operational', detail: 'Running on the in-memory development engine.' },
  not_configured: { state: 'down', detail: 'No search engine is connected yet.' },
  unreachable: { state: 'down', detail: 'The search engine does not answer.' },
}

/** An answer that is missing or not in the expected shape is unknown, never operational. */
export function describeHealth(body: unknown): ServiceHealth {
  const health = (body && typeof body === 'object' ? body : {}) as { status?: unknown, timestamp?: unknown, checks?: { database?: unknown, search?: unknown } }
  const overall: HealthState = health.status === 'operational' || health.status === 'degraded' || health.status === 'down' ? health.status : 'unknown'
  const database = health.checks?.database
  const search = SEARCH_DETAILS[String(health.checks?.search)] ?? { state: 'unknown' as const, detail: 'The search engine has not been checked.' }
  return {
    overall,
    headline: HEADLINES[overall],
    checkedAt: typeof health.timestamp === 'string' ? health.timestamp : null,
    services: [
      {
        name: 'Accounts and dashboard',
        note: 'Sign-in, projects, API keys, billing and the audit log.',
        state: database === 'ok' ? 'operational' : database === 'unreachable' ? 'down' : 'unknown',
        detail: database === 'ok' ? 'The database answers.' : database === 'unreachable' ? 'The database does not answer.' : 'The database has not been checked.',
      },
      { name: 'Search on the shared pool', note: 'Indexing and searching in every project\'s namespace.', ...search },
    ],
  }
}

/** A 503 still carries a report, so its body is read like any other answer. */
export async function loadServiceHealth(): Promise<ServiceHealth> {
  try {
    const response = await fetch('/api/health', { cache: 'no-store', headers: { Accept: 'application/json' } })
    return describeHealth(await response.json())
  }
  catch {
    return describeHealth(null)
  }
}
