import type { Query } from '../Billing/sql'
import ProjectSearchDay from '../Models/ProjectSearchDay'

const DAY_MS = 86_400_000

export interface SearchDay { day: string, searches: number }

/** The UTC day of a moment, as `project_search_days` stores it. */
export function utcDay(date: Date): string {
  return date.toISOString().slice(0, 10)
}

/** Add searches to a project's day, inside the caller's transaction. */
export function addSearches(query: Query, project: { id: number, teamId: number }, searches: number, at = new Date()): void {
  query(
    `INSERT INTO project_search_days (project_id, team_id, day, searches) VALUES (?, ?, ?, ?)
     ON CONFLICT (project_id, day) DO UPDATE SET searches = project_search_days.searches + excluded.searches`,
    [project.id, project.teamId, utcDay(at), searches],
  )
}

/** The last `days` UTC days, today included, with a zero where nothing was searched. */
export async function searchDays(projectId: number, days = 30, now = new Date()): Promise<SearchDay[]> {
  const all = Array.from({ length: days }, (_, i) => utcDay(new Date(now.getTime() - (days - 1 - i) * DAY_MS)))
  const rows = await ProjectSearchDay.where('project_id', projectId).where('day', '>=', all[0]!).get()
  const counts = new Map((rows as any[]).map(row => [String(row.day), Number(row.searches)]))
  return all.map(day => ({ day, searches: counts.get(day) ?? 0 }))
}
