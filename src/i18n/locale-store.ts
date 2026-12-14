import { APP_STORAGE_KEY } from '../config/app-config'
import { PreferencesManager } from '../store/preferences-manager'
import { getLocaleLoader } from './locale-loader'
import {
  AVAILABLE_LOCALES,
  BCP47_LOCALE_MAP,
  DEFAULT_LOCALE,
  detectBrowserLanguage,
} from './locale-meta'
import { en } from './locales/en'
import { interpolateTemplate, resolvePath } from './translation-resolver'
import type { LocaleInfo, SupportedLanguage, TranslationSchema } from './types'

const MAX_NUMBER_FORMAT_CACHE_SIZE = 128

interface LocaleEntry {
  meta: LocaleInfo
  translations: TranslationSchema
  loaded: boolean
}

export class LocaleStore {
  protected currentLang: SupportedLanguage | string = 'en'
  protected readonly locales = new Map<string, LocaleEntry>()
  private readonly inflightLoads = new Map<string, Promise<void>>()
  private readonly listeners = new Set<(lang: SupportedLanguage | string) => void>()
  private readonly numberFormatCache = new Map<string, Intl.NumberFormat>()
  private readonly pathCache = new Map<string, Map<string, unknown>>()

  constructor() {
    AVAILABLE_LOCALES.forEach((loc) => {
      this.locales.set(loc.code, {
        meta: loc,
        translations: en,
        loaded: loc.code === 'en',
      })
    })

    this.currentLang = this.detectInitialLanguage()
    this.applyDocumentLanguage(this.currentLang)
    if (this.currentLang !== 'en') {
      void this.preloadLocale(this.currentLang)
    }
  }

  private detectInitialLanguage(): SupportedLanguage {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const raw = window.localStorage.getItem(APP_STORAGE_KEY)
        if (raw) {
          const parsed = JSON.parse(raw) as { language?: unknown } | null
          if (parsed && typeof parsed.language === 'string' && this.locales.has(parsed.language)) {
            return parsed.language as SupportedLanguage
          }
        }
      } catch {
        // Fall back to PreferencesManager / navigator
      }
    }

    const stored = PreferencesManager.get('language')
    if (stored && stored !== 'en' && this.locales.has(stored)) {
      return stored as SupportedLanguage
    }

    return detectBrowserLanguage()
  }

  public async preloadLocale(code: string): Promise<void> {
    const entry = this.locales.get(code)
    if (entry?.loaded) {
      return
    }
    const loader = getLocaleLoader(code)
    if (!loader) {
      return
    }

    const existing = this.inflightLoads.get(code)
    if (existing) {
      return existing
    }

    const promise = loader()
      .then((translations) => {
        const meta = entry?.meta ?? AVAILABLE_LOCALES.find((l) => l.code === code) ?? DEFAULT_LOCALE
        this.locales.set(code, { meta, translations, loaded: true })
        this.pathCache.delete(code)
        if (this.currentLang === code) {
          this.notifyListeners(code)
        }
      })
      .catch((err: unknown) => {
        console.error(`[i18n] Failed to load locale '${code}':`, err)
      })
      .finally(() => {
        this.inflightLoads.delete(code)
      })

    this.inflightLoads.set(code, promise)
    return promise
  }

  public registerLocale(code: string, meta: LocaleInfo, translations: TranslationSchema): void {
    this.locales.set(code, { meta, translations, loaded: true })
    this.pathCache.delete(code)
  }

  public get currentLanguage(): SupportedLanguage | string {
    return this.currentLang
  }

  public getLocaleInfo(code?: string): LocaleInfo {
    const langCode = code || this.currentLang
    const entry = this.locales.get(langCode)
    return entry?.meta ?? AVAILABLE_LOCALES.find((l) => l.code === langCode) ?? DEFAULT_LOCALE
  }

  public getAvailableLocales(): LocaleInfo[] {
    return Array.from(this.locales.values(), (entry) => entry.meta)
  }

  public setLanguage(lang: SupportedLanguage | string): void {
    let targetLang = lang
    if (!this.locales.has(targetLang)) {
      console.warn(`Locale '${targetLang}' is not registered, defaulting to 'en'`)
      targetLang = 'en'
    }

    const entry = this.locales.get(targetLang)
    const needsLazyLoad = Boolean(entry && !entry.loaded && getLocaleLoader(targetLang))

    if (this.currentLang === targetLang) {
      if (needsLazyLoad) {
        void this.preloadLocale(targetLang)
      }
      return
    }

    this.currentLang = targetLang
    PreferencesManager.set('language', targetLang)
    this.applyDocumentLanguage(targetLang)
    this.notifyListeners(targetLang)

    if (needsLazyLoad) {
      void this.preloadLocale(targetLang)
    }
  }

  private applyDocumentLanguage(lang: SupportedLanguage | string): void {
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.lang = lang
    }
  }

  public onLanguageChange(callback: (lang: SupportedLanguage | string) => void): () => void {
    this.listeners.add(callback)
    return () => {
      this.listeners.delete(callback)
    }
  }

  public subscribe(callback: (lang: SupportedLanguage | string) => void): () => void {
    return this.onLanguageChange(callback)
  }

  private notifyListeners(lang: SupportedLanguage | string): void {
    for (const cb of Array.from(this.listeners)) {
      try {
        cb(lang)
      } catch (err) {
        console.error('Error in language change listener:', err)
      }
    }
  }

  public t(path: string, params?: Record<string, string | number>): string {
    const currentEntry = this.locales.get(this.currentLang)
    const isCurrentLoaded = Boolean(currentEntry?.loaded)
    let langMap = isCurrentLoaded ? this.pathCache.get(this.currentLang) : undefined
    let val: unknown

    if (langMap && langMap.has(path)) {
      val = langMap.get(path)
    } else {
      const currentTranslations = isCurrentLoaded ? currentEntry!.translations : undefined
      const fallbackTranslations = this.locales.get('en')?.translations
      val = resolvePath(currentTranslations, path)
      if (val === undefined) {
        val = resolvePath(fallbackTranslations, path)
      }
      if (isCurrentLoaded) {
        if (!langMap) {
          langMap = new Map<string, unknown>()
          this.pathCache.set(this.currentLang, langMap)
        }
        langMap.set(path, val)
      }
    }

    if (val === undefined) {
      return path
    }
    if (typeof val === 'string' && params) {
      return interpolateTemplate(val, params)
    }
    return String(val)
  }

  public formatNumber(value: number, options?: Intl.NumberFormatOptions): string {
    const mappedBcp47 = Object.prototype.hasOwnProperty.call(BCP47_LOCALE_MAP, this.currentLang)
      ? BCP47_LOCALE_MAP[this.currentLang]
      : undefined
    const bcp47 = mappedBcp47 || this.currentLang || 'en-US'
    const cacheKey = options ? `${bcp47}:${JSON.stringify(options)}` : bcp47
    let formatter = this.numberFormatCache.get(cacheKey)
    if (!formatter) {
      try {
        formatter = new Intl.NumberFormat(bcp47, options)
      } catch {
        formatter = new Intl.NumberFormat('en-US', options)
      }
      if (this.numberFormatCache.size >= MAX_NUMBER_FORMAT_CACHE_SIZE) {
        const oldestKey = this.numberFormatCache.keys().next().value
        if (oldestKey !== undefined) {
          this.numberFormatCache.delete(oldestKey)
        }
      }
      this.numberFormatCache.set(cacheKey, formatter)
    }
    return formatter.format(value)
  }

  protected getLoadedTranslations(lang: string): TranslationSchema | undefined {
    const entry = this.locales.get(lang)
    return entry?.loaded ? entry.translations : undefined
  }

  protected getAllLoadedTranslations(): TranslationSchema[] {
    const loaded: TranslationSchema[] = []
    for (const localeData of this.locales.values()) {
      if (localeData.loaded) {
        loaded.push(localeData.translations)
      }
    }
    return loaded
  }
}
