/**
 * What the dashboard pages about one project share: which projects the team
 * has, which one to open, and how a page keeps answers for a project it has
 * already left off the screen.
 */

import type { SettingsRequest, SettingsResponse } from './SettingsApi'
import { responseMessage, settingsApi } from './SettingsApi'

type Send = (request: SettingsRequest) => Promise<SettingsResponse>

export interface ProjectChoice { uuid: string, name: string, slug: string }

export interface ProjectPage {
  /** Empty when the page loaded. */
  error: string
  /** They have no team, or a role that may not see its projects. */
  forbidden: boolean
  permissions: Record<string, boolean>
  projects: ProjectChoice[]
  /** The project to open: the one asked for, the last one used, the team's default, or the first. */
  selected: string
}

const chosenKey = (teamId: number): string => `searchhq:project:${teamId}`
let teamId = 0

/** Open the same project on the next page. Kept for this browser tab, apart for each team. */
export function rememberProject(uuid: string): void {
  try {
    sessionStorage.setItem(chosenKey(teamId), uuid)
  }
  catch {
    // A browser that keeps nothing opens the default project.
  }
}

function rememberedProject(): string {
  try {
    return sessionStorage.getItem(chosenKey(teamId)) ?? ''
  }
  catch {
    return ''
  }
}

/** Load the team and its projects. `wanted` is a project named in the address. */
export async function loadProjectPage(send: Send, wanted = ''): Promise<ProjectPage> {
  const page: ProjectPage = { error: '', forbidden: false, permissions: {}, projects: [], selected: '' }
  const [context, list] = await Promise.all([send(settingsApi.teamContext()), send({ method: 'GET', path: '/api/projects' })])
  if (context.status !== 200 || !context.data?.data)
    return { ...page, forbidden: context.status === 403, error: responseMessage(context.data, 'Your team could not be loaded.') }
  const { team, permissions } = context.data.data
  page.permissions = permissions
  teamId = Number(team.id)
  if (list.status !== 200 || !Array.isArray(list.data?.data))
    return { ...page, forbidden: list.status === 403, error: responseMessage(list.data, 'Your projects could not be loaded.') }
  page.projects = list.data.data.map((row: any) => ({ uuid: String(row.uuid), name: String(row.name), slug: String(row.slug ?? '') }))
  const known = (uuid: string | null): boolean => page.projects.some(project => project.uuid === uuid)
  page.selected = [wanted, rememberedProject(), team.default_project].find(known) ?? page.projects[0]?.uuid ?? ''
  return page
}

/** The path of a project's own resource. */
export function projectPath(project: string, ...rest: string[]): string {
  return ['/api/projects', project, ...rest].map((part, index) => index === 0 ? part : encodeURIComponent(part)).join('/')
}

/** Why the engine refuses a document, by the name it gives the reason. */
const REFUSALS: Record<string, string> = {
  NoId: 'it has no id',
  NotAnObject: 'it is not a JSON object',
}

export const refusalReason = (error: string): string => REFUSALS[error] ?? error

/** What became of a batch of documents, in one or two sentences. */
export function indexOutcome(result: { put: number, failed: number, refused: number, errors?: Array<{ line: number, error: string }> }, collection: string): { ok: boolean, message: string } {
  const documents = (n: number): string => `${n.toLocaleString()} ${n === 1 ? 'document' : 'documents'}`
  const said = [result.put > 0 ? `Indexed ${documents(result.put)} into "${collection}".` : '']
  if (result.failed > 0) {
    const first = result.errors?.[0]
    said.push(`${documents(result.failed)} could not be indexed${first ? `. The first, number ${first.line}: ${refusalReason(first.error)}` : ''}.`)
  }
  if (result.refused > 0)
    said.push(`${documents(result.refused)} would go over your plan's document limit.`)
  return { ok: result.failed === 0 && result.refused === 0, message: said.filter(Boolean).join(' ') || 'No documents were indexed.' }
}

/** Narrow a search to one facet value, on top of the filter it already has. */
export function withFacet(filter: string, api: 'native' | 'typesense', field: string, value: string): string {
  // Quoted, so a value with a space or a comma in it stays one value.
  const part = api === 'typesense' ? `${field}:=\`${value}\`` : `${field} = "${value.replace(/["\\]/g, '\\$&')}"`
  const current = filter.trim()
  if (!current)
    return part
  const and = api === 'typesense' ? ' && ' : ' AND '
  if (current.split(and).includes(part))
    return current
  // An OR in the filter must not take the new part as one of its choices.
  return / OR |\|\|/i.test(current) && !/^\([^()]*\)$/.test(current) ? `(${current})${and}${part}` : `${current}${and}${part}`
}

/** The entries of a comma-separated field, each once. */
export function splitList(text: string): string[] {
  return [...new Set(text.split(',').map(entry => entry.trim()).filter(Boolean))]
}

/**
 * The documents a curation pins, in the order they are written. A rule being
 * changed keeps the positions it had, which need not start at 1 or be in a row.
 */
export function pinnedDocuments(text: string, before: Array<{ position: number }> = []): Array<{ id: string, position: number }> {
  const taken = before.map(pin => pin.position).sort((a, b) => a - b)
  let last = 0
  return splitList(text).map((id, index) => {
    last = taken[index] ?? last + 1
    return { id, position: last }
  })
}
