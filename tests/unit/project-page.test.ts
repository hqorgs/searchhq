import { describe, expect, it } from 'bun:test'
import { indexOutcome, loadProjectPage, pinnedDocuments, projectPath, splitList, withFacet } from '../../resources/components/ProjectPage'
import { responseMessage } from '../../resources/components/SettingsApi'
import { newestOnly } from '../../resources/functions/newestOnly'

/** Answers `/api/team` and `/api/projects` as given. */
function api(team: { status: number, data: any }, projects: { status: number, data: any }) {
  return async (request: { path: string }) => request.path === '/api/team' ? team : projects
}

const team = { status: 200, data: { data: { team: { id: 4, default_project: 'b' }, permissions: { 'projects.manage': true } } } }
const rows = { status: 200, data: { data: [{ uuid: 'a', name: 'Newest', slug: 'newest' }, { uuid: 'b', name: 'Default', slug: 'default' }] } }

describe('the project a dashboard page opens', () => {
  it('is the one in the address, else the team\'s default, else the first', async () => {
    expect((await loadProjectPage(api(team, rows), 'a')).selected).toBe('a')
    expect((await loadProjectPage(api(team, rows))).selected).toBe('b')
    expect((await loadProjectPage(api(team, rows), 'of-another-team')).selected).toBe('b')
    const noDefault = { status: 200, data: { data: { team: { id: 4, default_project: null }, permissions: {} } } }
    expect((await loadProjectPage(api(noDefault, rows))).selected).toBe('a')
  })

  it('is none when there are no projects, which is not an error', async () => {
    const page = await loadProjectPage(api(team, { status: 200, data: { data: [] } }))
    expect(page).toMatchObject({ error: '', projects: [], selected: '' })
  })

  it('tells a failed request from an empty list', async () => {
    expect(await loadProjectPage(api(team, { status: 500, data: {} }))).toMatchObject({ error: 'Your projects could not be loaded.', forbidden: false })
    expect(await loadProjectPage(api(team, { status: 403, data: { message: 'No keys.view' } }))).toMatchObject({ error: 'No keys.view', forbidden: true })
    expect((await loadProjectPage(api({ status: 0, data: { message: 'Network error.' } }, rows))).error).toBe('Network error.')
  })
})

describe('the reason a page shows for a refusal', () => {
  it.each([
    ['a refused request', { error: 'Unprocessable Entity', message: 'That name is taken.', status: 422 }, 'That name is taken.'],
    ['a field that failed validation', { success: false, message: 'Validation failed', errors: { name: ['A name is required.'] } }, 'A name is required.'],
    ['an answer with only an error', { error: 'This link has expired.' }, 'This link has expired.'],
    ['no reason at all', {}, 'It did not work.'],
    ['no answer at all', null, 'It did not work.'],
  ])('comes from %s', (_, data, shown) => {
    expect(responseMessage(data, 'It did not work.')).toBe(shown)
  })
})

describe('what the project pages share', () => {
  it('knows the newest of several loads', () => {
    const turn = newestOnly()
    const first = turn()
    expect(first()).toBe(true)
    const second = turn()
    expect(first()).toBe(false)
    expect(second()).toBe(true)
  })

  it('escapes names in a path', () => {
    expect(projectPath('p', 'collections', 'a b', 'documents', 'x/y')).toBe('/api/projects/p/collections/a%20b/documents/x%2Fy')
  })

  it('says how many documents were not indexed, and why', () => {
    expect(indexOutcome({ put: 1, failed: 0, refused: 0 }, 'c')).toEqual({ ok: true, message: 'Indexed 1 document into "c".' })
    expect(indexOutcome({ put: 0, failed: 1, refused: 0, errors: [{ line: 1, error: 'NoId' }] }, 'c')).toEqual({ ok: false, message: '1 document could not be indexed. The first, number 1: it has no id.' })
    expect(indexOutcome({ put: 2, failed: 0, refused: 3 }, 'c').message).toBe('Indexed 2 documents into "c". 3 documents would go over your plan\'s document limit.')
  })

  it('adds a facet to the filter, in the language of the API', () => {
    expect(withFacet('', 'native', 'kind', 'a "b"')).toBe('kind = "a \\"b\\""')
    expect(withFacet('price > 5', 'native', 'kind', 'x')).toBe('price > 5 AND kind = "x"')
    expect(withFacet('price:>5', 'typesense', 'kind', 'x y')).toBe('price:>5 && kind:=`x y`')
    // The same chip twice changes nothing, and an OR keeps its meaning.
    expect(withFacet('price > 5 AND kind = "x"', 'native', 'kind', 'x')).toBe('price > 5 AND kind = "x"')
    expect(withFacet('a = 1 OR b = 2', 'native', 'kind', 'x')).toBe('(a = 1 OR b = 2) AND kind = "x"')
  })

  it('keeps the positions of a curation being changed', () => {
    expect(splitList(' a, b ,,a')).toEqual(['a', 'b'])
    expect(pinnedDocuments('a, b')).toEqual([{ id: 'a', position: 1 }, { id: 'b', position: 2 }])
    expect(pinnedDocuments('b, a, c', [{ position: 5 }, { position: 2 }])).toEqual([{ id: 'b', position: 2 }, { id: 'a', position: 5 }, { id: 'c', position: 6 }])
    expect(pinnedDocuments('')).toEqual([])
  })
})
