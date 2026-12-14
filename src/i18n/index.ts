import { I18nManager } from './i18n-manager'

export { I18nManager } from './i18n-manager'
export {
  AVAILABLE_LOCALES,
  BCP47_LOCALE_MAP,
  DEFAULT_LOCALE,
  detectBrowserLanguage,
  FLAG_CODE_MAP,
  getLocaleFlagUrl,
  isSupportedLanguage,
} from './locale-meta'
export { LocaleStore } from './locale-store'
export type {
  BuiltInLocaleInfo,
  CatalogSection,
  ItemTranslation,
  LocaleInfo,
  SupportedLanguage,
  TranslationSchema,
} from './types'

export const i18n = new I18nManager()
