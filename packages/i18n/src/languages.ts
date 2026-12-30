export const LANGUAGES = ['en', 'ru'] as const

export type Language = (typeof LANGUAGES)[number]

export const LANGUAGE_NAMES: Record<Language, string> = {
  en: 'English',
  ru: 'Русский',
}

/** The stored value when it is a supported language, else English. */
export function parseLanguage(value: string | null | undefined): Language | null {
  return LANGUAGES.find((language) => language === value) ?? null
}

/** Picks Russian for a Russian device or browser locale, English otherwise. */
export function detectLanguage(locale: string | null | undefined): Language {
  return locale?.toLowerCase().startsWith('ru') ? 'ru' : 'en'
}
