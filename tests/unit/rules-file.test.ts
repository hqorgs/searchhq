import { describe, expect, it } from 'bun:test'
import { readRulesFile, rulesFileHref } from '../../resources/functions/rulesFile'

const synonym = { id: 'a', synonyms: ['boot', 'wellington'] }
const curation = { id: 'b', rule: { query: 'boot', match: 'exact' }, includes: [{ id: '1', position: 1 }] }

describe('a file of rules', () => {
  it('reads back what it exports', () => {
    const rules = { synonyms: [synonym], curations: [curation] }
    expect(readRulesFile(decodeURIComponent(rulesFileHref(rules).split(',').slice(1).join(',')))).toEqual(rules)
  })

  it('reads what Typesense answers', () => {
    expect(readRulesFile(JSON.stringify({ synonyms: [synonym] }))).toEqual({ synonyms: [synonym], curations: [] })
    expect(readRulesFile(JSON.stringify({ overrides: [curation] }))).toEqual({ synonyms: [], curations: [curation] })
    expect(readRulesFile(JSON.stringify({ name: 'set', items: [synonym, curation] }))).toEqual({ synonyms: [synonym], curations: [curation] })
    expect(readRulesFile(JSON.stringify([synonym]))).toEqual({ synonyms: [synonym], curations: [] })
  })

  it('says what is wrong with a file', () => {
    expect(() => readRulesFile('{')).toThrow('not valid JSON')
    expect(() => readRulesFile('{"synonyms":[]}')).toThrow('no synonyms or curations')
    expect(() => readRulesFile('{"synonyms":["a"]}')).toThrow('not a rule')
  })
})
