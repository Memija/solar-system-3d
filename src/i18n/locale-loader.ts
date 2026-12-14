import type { SupportedLanguage, TranslationSchema } from './types'

export type LazyLocaleCode = Exclude<SupportedLanguage, 'en'>

export const LOCALE_LOADERS: Record<LazyLocaleCode, () => Promise<TranslationSchema>> = {
  id: () => import('./locales/id').then((m) => m.id),
  bs: () => import('./locales/bs').then((m) => m.bs),
  de: () => import('./locales/de').then((m) => m.de),
  pl: () => import('./locales/pl').then((m) => m.pl),
  sr: () => import('./locales/sr').then((m) => m.sr),
}

export function getLocaleLoader(code: string): (() => Promise<TranslationSchema>) | undefined {
  if (!Object.prototype.hasOwnProperty.call(LOCALE_LOADERS, code)) {
    return undefined
  }
  return LOCALE_LOADERS[code as LazyLocaleCode]
}
