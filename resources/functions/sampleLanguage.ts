import type { SampleLanguage } from './requestSamples'

const KEY = 'searchhq:sample-language'
const CHANGED = 'searchhq:sample-language'
const LANGUAGES: readonly string[] = ['http', 'curl', 'javascript', 'python'] satisfies SampleLanguage[]

/** The language somebody last read samples in. */
export function savedSampleLanguage(): SampleLanguage {
  try {
    const saved = localStorage.getItem(KEY) ?? ''
    return LANGUAGES.includes(saved) ? saved as SampleLanguage : 'http'
  }
  catch {
    // Storage may be switched off.
    return 'http'
  }
}

/** Show every sample on the page in this language, and the next page's too. */
export function pickSampleLanguage(language: SampleLanguage): void {
  try {
    localStorage.setItem(KEY, language)
  }
  catch {}
  globalThis.dispatchEvent(new CustomEvent(CHANGED, { detail: language }))
}

/** Calls back when a language is picked. Returns what stops it. */
export function onSampleLanguage(listener: (language: SampleLanguage) => void): () => void {
  const heard = (event: Event) => listener((event as CustomEvent<SampleLanguage>).detail)
  globalThis.addEventListener(CHANGED, heard)
  return () => globalThis.removeEventListener(CHANGED, heard)
}
