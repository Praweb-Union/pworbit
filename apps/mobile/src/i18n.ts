import i18n from 'i18next'
import { initReactI18next, useTranslation as useReactTranslation } from 'react-i18next'
import { useSyncExternalStore } from 'react'
import { detectLanguage, LANGUAGE_NAMES, LANGUAGES, parseLanguage, resources, type Language } from '@orbit/i18n'

import { storage } from './storage'

export { LANGUAGES, LANGUAGE_NAMES, type Language }
export { i18n }

const STORAGE_KEY = 'orbit.language'

function deviceLocale(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale
  } catch {
    return undefined
  }
}

let language: Language = detectLanguage(deviceLocale())

if (!i18n.isInitialized) {
  void i18n.use(initReactI18next).init({
    resources,
    lng: language,
    fallbackLng: 'en',
    supportedLngs: [...LANGUAGES],
    interpolation: { escapeValue: false },
    initAsync: false,
    react: { useSuspense: false },
  })
}

const listeners = new Set<() => void>()
i18n.on('languageChanged', (next) => {
  listeners.forEach((listener) => listener())
})

/** Changes the interface language and saves it on this device. */
export async function setLanguage(next: Language): Promise<void> {
  language = next
  await i18n.changeLanguage(next)
  await storage.set(STORAGE_KEY, next).catch(() => undefined)
}

/** Reads the saved language at startup; the device locale stays when there is none. */
export async function loadLanguage(): Promise<void> {
  const stored = await storage.get(STORAGE_KEY).catch(() => null)
  const next = parseLanguage(stored)
  if (next && next !== language) await i18n.changeLanguage(next)
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The current interface language and the way to change it. Re-renders on a change. */
export function useLanguage(): { language: Language; setLanguage: (next: Language) => Promise<void> } {
  const current = useSyncExternalStore(
    subscribe,
    () => parseLanguage(i18n.resolvedLanguage) ?? parseLanguage(i18n.language) ?? 'en',
  )
  return { language: current, setLanguage }
}

/** `useTranslation` from react-i18next, after this module has initialised the one i18next instance. */
export function useTranslation(namespace?: string) {
  return useReactTranslation(namespace)
}
