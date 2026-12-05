import type { TranslationSchema } from './types'

export const LOCALE_LOADERS: Record<string, () => Promise<TranslationSchema>> = {
  id: () => import('./locales/id').then((m) => m.id),
  bs: () => import('./locales/bs').then((m) => m.bs),
  de: () => import('./locales/de').then((m) => m.de),
  pl: () => import('./locales/pl').then((m) => m.pl),
  sr: () => import('./locales/sr').then((m) => m.sr),
}
