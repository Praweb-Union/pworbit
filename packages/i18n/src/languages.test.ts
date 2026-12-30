import { expect, test } from 'bun:test'
import { detectLanguage, parseLanguage } from './languages'
import { en } from './en'
import { ru } from './ru'

/** Every key path of a nested translation object. */
function keyPaths(value: unknown, prefix = ''): string[] {
  if (typeof value !== 'object' || value === null) return [prefix]
  return Object.entries(value).flatMap(([key, child]) => keyPaths(child, prefix ? `${prefix}.${key}` : key))
}

test('detectLanguage picks Russian for a Russian locale and English otherwise', () => {
  expect(detectLanguage('ru-RU')).toBe('ru')
  expect(detectLanguage('RU')).toBe('ru')
  expect(detectLanguage('en-US')).toBe('en')
  expect(detectLanguage(undefined)).toBe('en')
})

test('parseLanguage only accepts supported languages', () => {
  expect(parseLanguage('ru')).toBe('ru')
  expect(parseLanguage('en')).toBe('en')
  expect(parseLanguage('de')).toBeNull()
  expect(parseLanguage(null)).toBeNull()
})

test('the Russian locale has the same keys as the English one', () => {
  expect(keyPaths(ru).sort()).toEqual(keyPaths(en).sort())
})
