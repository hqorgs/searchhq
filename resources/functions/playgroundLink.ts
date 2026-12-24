/** The playground's search in its address, so it can be reloaded, shared and linked to, and the choices its fields offer. */

export interface PlaygroundLink {
  project?: string
  collection?: string
  q?: string
  filter?: string
  sort?: string
  /** Comma-separated column names. */
  facets?: string
  api?: 'native' | 'typesense'
  mode?: 'lexical' | 'vector' | 'hybrid'
  typos?: number
  /** The vector's field and its JSON list of numbers. */
  field?: string
  vector?: string
}

/** What the playground opens with, so an address names only what differs. */
const DEFAULTS: PlaygroundLink = { api: 'native', mode: 'lexical', typos: 1 }
/** A vector longer than this stays out of the address: browsers and servers cut very long ones. */
const LONGEST_VECTOR = 2000

/** The playground with a search filled in. It runs when the reader says so, as every search is counted. */
export function playgroundHref(link: PlaygroundLink): string {
  const params = new URLSearchParams()
  for (const [name, value] of Object.entries(link)) {
    if (value !== undefined && value !== '' && value !== DEFAULTS[name as keyof PlaygroundLink] && !(name === 'vector' && String(value).length > LONGEST_VECTOR))
      params.set(name, String(value))
  }
  return `/dashboard/playground${params.size ? `?${params}` : ''}`
}

/** What `playgroundHref` wrote. An unknown choice is the default. */
export function readPlaygroundLink(search: string | Record<string, string>): PlaygroundLink & Required<Pick<PlaygroundLink, 'api' | 'mode' | 'typos'>> {
  const params = new URLSearchParams(search)
  const text = (name: string): string | undefined => params.get(name) || undefined
  const mode = params.get('mode')
  const typos = params.get('typos')
  return {
    project: text('project'),
    collection: text('collection'),
    q: text('q'),
    filter: text('filter'),
    sort: text('sort'),
    facets: text('facets'),
    field: text('field'),
    vector: text('vector'),
    api: params.get('api') === 'typesense' ? 'typesense' : 'native',
    mode: mode === 'vector' || mode === 'hybrid' ? mode : 'lexical',
    typos: typos === '0' || typos === '2' ? Number(typos) : 1,
  }
}

export interface Column { name: string, type: string }
export interface Choice { value: string, label: string }

/** The orders a collection's columns allow, in the words of the API searched. A place has none. */
export function sortChoices(columns: Column[], api: 'native' | 'typesense'): Choice[] {
  return columns.filter(column => column.type !== 'geo').flatMap(({ name, type }) => {
    const [up, down] = type === 'keyword' ? ['A to Z', 'Z to A'] : ['lowest first', 'highest first']
    return api === 'typesense'
      ? [{ value: `${name}:asc`, label: `${name}, ${up}` }, { value: `${name}:desc`, label: `${name}, ${down}` }]
      : [{ value: name, label: `${name}, ${up}` }, { value: `-${name}`, label: `${name}, ${down}` }]
  })
}

/** How a filter on each column begins, in the words of the API searched. */
export function filterStarts(columns: Column[], api: 'native' | 'typesense'): Choice[] {
  return columns.filter(column => column.type !== 'geo').map(({ name, type }) => {
    const operator = type === 'keyword' ? '=' : '>='
    return { value: api === 'typesense' ? `${name}:${operator}` : `${name} ${operator} `, label: `${name} (${type})` }
  })
}
