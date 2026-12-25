/** A collection's fields and columns, as the dashboard's forms write them: `title, body` and `price:float, brand:keyword`. */

export interface SchemaColumn { name: string, type: string }
export interface CollectionSchema { fields: string[], columns: SchemaColumn[] }

const entries = (text: string): string[] => text.split(',').map(entry => entry.trim()).filter(Boolean)

/** A column without a type is a keyword. */
export function readColumns(text: string): SchemaColumn[] {
  return entries(text).map((entry) => {
    const [name = '', type] = entry.split(':').map(part => part.trim())
    return { name, type: type || 'keyword' }
  })
}

export const readFields = (text: string): string[] => [...new Set(entries(text))]

export const writeColumns = (columns: SchemaColumn[]): string => columns.map(({ name, type }) => `${name}:${type}`).join(', ')

/** What changing one schema into the other does, in sentences. Empty when they are the same. */
export function schemaChanges(before: CollectionSchema, after: CollectionSchema): string[] {
  const typeOf = (schema: CollectionSchema, name: string): string | undefined => schema.columns.find(column => column.name === name)?.type
  // A new keyword column is searched as text as well, and says so below.
  const added = after.columns.filter(({ name }) => typeOf(before, name) === undefined)
  const alsoText = added.filter(({ name, type }) => type === 'keyword' && !after.fields.includes(name)).map(({ name }) => name)
  const said = [
    { names: after.fields.filter(name => !before.fields.includes(name)), say: 'Searches % as text.' },
    { names: before.fields.filter(name => !after.fields.includes(name)), say: 'Stops searching % as text.' },
    { names: added.map(({ name, type }) => `${name} (${type})`), say: 'Adds the column %.' },
    { names: alsoText, say: '% is searched as text too: a keyword added later always is.' },
    { names: after.columns.filter(({ name, type }) => ![undefined, type].includes(typeOf(before, name))).map(({ name, type }) => `${name} to ${type}`), say: 'Changes the type of %.' },
    { names: before.columns.filter(({ name }) => typeOf(after, name) === undefined).map(({ name }) => name), say: 'Drops the column %. Filters, sorting and facets on it stop working.' },
  ]
  return said.filter(({ names }) => names.length > 0).map(({ names, say }) => say.replace('%', () => names.join(', ')))
}
