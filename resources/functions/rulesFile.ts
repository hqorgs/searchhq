/** Synonyms and curations as a file: made by the relevance page, and read by it from here or from Typesense. */

export interface RulesFile { synonyms: Array<Record<string, unknown>>, curations: Array<Record<string, unknown>> }

export function rulesFileHref(rules: { synonyms: object[], curations: object[] }): string {
  return `data:application/json;charset=utf-8,${encodeURIComponent(`${JSON.stringify(rules, null, 2)}\n`)}`
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * Reads a file of rules. Typesense calls curations overrides, and answers a
 * collection's rules as `{ synonyms: [...] }` or `{ overrides: [...] }` and a
 * set's as `{ items: [...] }`. In a plain list, a rule with a query of its own
 * is a curation. Throws an error that says what is wrong with the file.
 */
export function readRulesFile(text: string): RulesFile {
  let file: unknown
  try {
    file = JSON.parse(text)
  }
  catch {
    throw new Error('This file is not valid JSON.')
  }
  const rules: RulesFile = { synonyms: [], curations: [] }
  const loose = Array.isArray(file) ? file : isObject(file) && Array.isArray(file.items) ? file.items : []
  const named = isObject(file) ? file : {}
  const lists = [
    [named.synonyms, rules.synonyms],
    [named.curations, rules.curations],
    [named.overrides, rules.curations],
    [loose.filter(rule => !(isObject(rule) && isObject(rule.rule))), rules.synonyms],
    [loose.filter(rule => isObject(rule) && isObject(rule.rule)), rules.curations],
  ] as const
  for (const [list, kept] of lists) {
    for (const rule of Array.isArray(list) ? list : []) {
      if (!isObject(rule))
        throw new Error('This file holds something that is not a rule.')
      kept.push(rule)
    }
  }
  if (rules.synonyms.length + rules.curations.length === 0)
    throw new Error('This file has no synonyms or curations.')
  return rules
}
