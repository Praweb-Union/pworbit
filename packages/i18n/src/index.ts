import { en } from './en'
import { ru } from './ru'

export { en } from './en'
export { ru } from './ru'
export { LANGUAGES, LANGUAGE_NAMES, detectLanguage, parseLanguage, type Language } from './languages'

/** The i18next resources of every supported language, keyed by language code. */
export const resources = {
  en,
  ru,
} as const

export const DEFAULT_LANGUAGE = 'en' as const
