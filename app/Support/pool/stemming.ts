import type { StemLanguage } from './types'
import { HttpError } from '@stacksjs/error-handling'

const STEM_ALIASES: Record<string, StemLanguage> = {
  '': 'none',
  'none': 'none',
  'off': 'none',
  'en': 'en',
  'eng': 'en',
  'english': 'en',
  'fr': 'fr',
  'fra': 'fr',
  'french': 'fr',
  'de': 'de',
  'deu': 'de',
  'german': 'de',
  'es': 'es',
  'spa': 'es',
  'spanish': 'es',
  'pt': 'pt',
  'por': 'pt',
  'portuguese': 'pt',
  'it': 'it',
  'ita': 'it',
  'italian': 'it',
  'nl': 'nl',
  'nld': 'nl',
  'dutch': 'nl',
}

export function validateStemLanguage(raw: unknown): StemLanguage {
  if (raw === undefined || raw === null || raw === '')
    return 'none'
  const normalized = String(raw).trim().toLowerCase()
  const mapped = STEM_ALIASES[normalized]
  if (!mapped)
    throw new HttpError(422, `Unknown stemming language "${String(raw)}". Supported: none, en, fr, de, es, pt, it, nl.`)
  return mapped
}

export function safeParseStemLanguage(raw: unknown): StemLanguage {
  if (raw === undefined || raw === null || raw === '')
    return 'none'
  const normalized = String(raw).trim().toLowerCase()
  return STEM_ALIASES[normalized] ?? 'none'
}

export function stemFallbackToken(word: string, lang: StemLanguage): string {
  if (lang === 'none' || word.length < 4 || /\d/.test(word))
    return word
  if (lang === 'en') {
    const irregular: Record<string, string> = {
      running: 'run',
      ran: 'run',
      runs: 'run',
      studies: 'studi',
      studying: 'studi',
      studied: 'studi',
      connected: 'connect',
      connecting: 'connect',
      connection: 'connect',
      connections: 'connect',
    }
    if (irregular[word])
      return irregular[word]!
    if (word.endsWith('ies') && word.length > 4)
      return `${word.slice(0, -3)}i`
    if (word.endsWith('ing') && word.length > 5)
      return word.slice(0, -3).replace(/([bcdfghjklmnpqrstvwxz])\1$/, '$1')
    if (word.endsWith('ed') && word.length > 4)
      return word.slice(0, -2).replace(/([bcdfghjklmnpqrstvwxz])\1$/, '$1')
    if (word.endsWith('es') && word.length > 4)
      return word.slice(0, -2)
    if (word.endsWith('s') && !word.endsWith('ss') && word.length > 3)
      return word.slice(0, -1)
    return word
  }
  const suffixesByLang: Record<Exclude<StemLanguage, 'none' | 'en'>, string[]> = {
    fr: ['ement', 'ation', 'ations', 'ments', 'ment', 'euse', 'eux', 'er', 'ir', 'es', 's'],
    de: ['ungen', 'ung', 'heit', 'keit', 'lich', 'isch', 'ern', 'en', 'er', 'es', 'e', 's'],
    es: ['aciones', 'acion', 'mente', 'ando', 'iendo', 'ados', 'idos', 'es', 's'],
    pt: ['acoes', 'acao', 'mente', 'ando', 'endo', 'indo', 'ados', 'idos', 'es', 's'],
    it: ['azioni', 'azione', 'mente', 'ando', 'endo', 'ati', 'iti', 'e', 'i'],
    nl: ['heden', 'heid', 'ingen', 'ing', 'lijk', 'en', 's'],
  }
  for (const suffix of suffixesByLang[lang]) {
    if (word.endsWith(suffix) && word.length - suffix.length >= 3)
      return word.slice(0, -suffix.length)
  }
  return word
}
