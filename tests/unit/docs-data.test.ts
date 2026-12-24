import { describe, expect, it } from 'bun:test'
import { readFileSync } from 'node:fs'
import searchhq from '../../config/searchhq'
import { docCategories, docPages, docSectionId } from '../../resources/data/docs'
import { features } from '../../resources/data/features'
import { ENGINE_COMMIT, ENGINE_ZIG, quickSnippets } from '../../resources/data/quickstart'

const sections = docPages.flatMap(page => page.sections.map(section => ({ ...section, page })))
const samples = [...sections.map(section => section.code ?? ''), ...Object.values(quickSnippets).map(snippet => snippet.code)]
const tableOf = (slug: string, heading: string) => sections.find(section => section.page.slug === slug && section.heading === heading)!.table!

describe('the docs', () => {
  it('lists every page once, in a group that exists', () => {
    expect(new Set(docPages.map(page => page.slug)).size).toBe(docPages.length)
    for (const page of docPages) {
      expect(docCategories, page.slug).toContain(page.category)
      const ids = page.sections.map(section => docSectionId(section.heading))
      expect(new Set(ids).size, page.slug).toBe(ids.length)
    }
  })

  it('links only to pages and sections there are', () => {
    const known = new Set([
      '/pricing',
      '/api/openapi.json',
      ...docPages.flatMap(page => [`/docs/${page.slug}`, ...page.sections.map(section => `/docs/${page.slug}#${docSectionId(section.heading)}`)]),
      ...features.map(feature => `/features/${feature.slug}`),
    ])
    for (const { body, table, page } of sections) {
      for (const [, href] of [body, ...table?.rows.flat() ?? []].join('\n').matchAll(/\]\((\/[^)\s]*)\)/g))
        expect(known.has(href!), `${page.slug} links to ${href}`).toBe(true)
    }
  })

  it('gives every table row a cell for each column', () => {
    for (const { table, heading } of sections) {
      for (const row of table?.rows ?? [])
        expect(row.length, `${heading}: ${row[0]}`).toBe(table!.columns.length)
    }
  })

  it('takes plan limits and roles from the configuration', () => {
    const plans = tableOf('limits-and-errors', 'What each plan allows').rows
    expect(plans.map(row => row.slice(1).map(cell => Number(cell.replaceAll(',', ''))))).toEqual(Object.values(searchhq.pool.tiers).map(tier =>
      [tier.maxProjects, tier.maxCollections, tier.maxDocuments, tier.searchesPerSecond, tier.includedSearches]))
    const { columns, rows } = tableOf('teams-and-roles', 'What each role can do')
    const allowed = Object.values(searchhq.teamPermissions) as string[][]
    expect(new Set(allowed.flat())).toEqual(new Set(columns.slice(1).map(role => role.toLowerCase())))
    expect(rows.flat().filter(cell => cell === 'Yes')).toHaveLength(allowed.flat().length)
  })
})

describe('samples that start an engine', () => {
  it('build the engine and Zig version CI tests with', () => {
    const ci = readFileSync('.github/workflows/ci.yml', 'utf8')
    expect(ci).toContain(`ZIG_SEARCH_REF: ${ENGINE_COMMIT}\n`)
    expect(ci).toContain(`ZIG_SEARCH_ZIG: ${ENGINE_ZIG}\n`)
  })

  it('give it the admin key it needs, and wait for it before using it', () => {
    const starting = samples.filter(code => /zig-search serve /.test(code))
    expect(starting.length).toBeGreaterThan(4)
    for (const code of starting) {
      expect(code).toContain('ZIG_SEARCH_ADMIN_KEY')
      if (/ serve .*&$/m.test(code))
        expect(code).toMatch(/--retry-connrefused http:\/\/127\.0\.0\.1:8108\/health/)
    }
  })
})
