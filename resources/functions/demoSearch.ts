export interface DemoHit {
  id: string
  /** Letters that had to be corrected to match. */
  typos: number
  document: { id: string, title: string, subtitle: string, category: string, tags: string[] }
}

export interface DemoAnswer {
  engine: 'zig-search' | 'in-process'
  stem: 'en' | 'none'
  typos: number
  found: number
  took_ms: number
  facets: { category: Array<{ value: string, count: number }> }
  hits: DemoHit[]
}

export interface DemoRequest {
  q: string
  category?: string
  stem: boolean
  typos: number
}

export interface DemoListener {
  onAnswer: (answer: DemoAnswer) => void
  onError: () => void
}

export interface DemoSession {
  /** Search now, or once typing pauses. Only the newest search is answered. */
  search: (request: DemoRequest, when?: 'now' | 'typing') => void
  cancel: () => void
}

const TYPING_PAUSE_MS = 80

/** Searches the sample documents for the home page and /demo. */
export function demoSession({ onAnswer, onError }: DemoListener): DemoSession {
  let request: AbortController | undefined
  let timer: ReturnType<typeof setTimeout> | undefined

  function cancel(): void {
    clearTimeout(timer)
    request?.abort()
    request = undefined
  }

  async function run({ q, category, stem, typos }: DemoRequest): Promise<void> {
    const mine = new AbortController()
    request = mine
    const params = new URLSearchParams({ stem: stem ? 'en' : 'none', typos: String(typos) })
    if (q.trim())
      params.set('q', q.trim())
    if (category)
      params.set('category', category)
    try {
      const response = await fetch(`/api/demo/search?${params}`, { headers: { Accept: 'application/json' }, signal: mine.signal })
      const answer = response.ok ? (await response.json() as { data?: DemoAnswer }).data : undefined
      if (request !== mine)
        return
      if (answer && Array.isArray(answer.hits))
        onAnswer(answer)
      else
        onError()
    }
    catch {
      if (request === mine)
        onError()
    }
  }

  return {
    cancel,
    search(next, when = 'now') {
      cancel()
      timer = setTimeout(() => void run(next), when === 'typing' ? TYPING_PAUSE_MS : 0)
    },
  }
}

export function typoBadge(hit: DemoHit): string {
  if (!hit.typos)
    return ''
  return hit.typos === 1 ? '1 typo corrected' : `${hit.typos} typos corrected`
}

export function hitCount(found: number): string {
  return found === 1 ? '1 result' : `${found} results`
}
