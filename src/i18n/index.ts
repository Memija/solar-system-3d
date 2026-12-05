import { APP_STORAGE_KEY } from '../config/app-config'
import { PreferencesManager } from '../store/preferences-manager'
import { LOCALE_LOADERS } from './locale-loader'
import {
  AVAILABLE_LOCALES,
  BCP47_LOCALE_MAP,
  COMET_ALIASES,
  CONSTELLATION_ALIASES,
  FLAG_CODE_MAP,
  getLocaleFlagUrl,
  SPACECRAFT_ALIASES,
} from './locale-meta'
import { en } from './locales/en'
import type { ItemTranslation, LocaleInfo, SupportedLanguage, TranslationSchema } from './types'

export { AVAILABLE_LOCALES, FLAG_CODE_MAP, getLocaleFlagUrl }
export type * from './types'

interface LocaleEntry {
  meta: LocaleInfo
  translations: TranslationSchema
  loaded: boolean
}

function resolveWithAliases<T>(
  map: Record<string, T> | undefined,
  canonicalName: string,
  aliases: Record<string, string[]>,
): T | undefined {
  if (!map) {
    return undefined
  }
  if (map[canonicalName]) {
    return map[canonicalName]
  }
  const candidates = aliases[canonicalName] || []
  for (const cand of candidates) {
    if (map[cand]) {
      return map[cand]
    }
  }
  return undefined
}

function detectBrowserLanguage(): SupportedLanguage {
  if (typeof navigator === 'undefined' || !navigator.language) {
    return 'en'
  }
  const browserLang = navigator.language.toLowerCase()
  if (browserLang.startsWith('id')) {
    return 'id'
  }
  if (
    browserLang.startsWith('bs') ||
    browserLang.startsWith('hr') ||
    browserLang.startsWith('sh') ||
    browserLang.startsWith('cnr')
  ) {
    return 'bs'
  }
  if (browserLang.startsWith('de')) {
    return 'de'
  }
  if (browserLang.startsWith('pl')) {
    return 'pl'
  }
  if (browserLang.startsWith('sr')) {
    return 'sr'
  }
  return 'en'
}

class I18nManager {
  private currentLang: SupportedLanguage | string = 'en'
  private readonly locales = new Map<string, LocaleEntry>()
  private readonly inflightLoads = new Map<string, Promise<void>>()
  private readonly listeners = new Set<(lang: SupportedLanguage | string) => void>()
  private readonly numberFormatCache = new Map<string, Intl.NumberFormat>()
  private readonly pathCache = new Map<string, Map<string, unknown>>()
  private readonly paramRegexCache = new Map<string, RegExp>()

  constructor() {
    AVAILABLE_LOCALES.forEach((loc) => {
      const code = loc.code as string
      this.locales.set(code, {
        meta: loc,
        translations: en,
        loaded: code === 'en',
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
    const loader = LOCALE_LOADERS[code]
    if (!loader) {
      return
    }

    const existing = this.inflightLoads.get(code)
    if (existing) {
      return existing
    }

    const promise = loader()
      .then((translations) => {
        const meta =
          entry?.meta || AVAILABLE_LOCALES.find((l) => l.code === code) || AVAILABLE_LOCALES[0]
        this.locales.set(code, { meta, translations, loaded: true })
        this.pathCache.delete(code)
        if (this.currentLang === code) {
          this.notifyListeners(code)
        }
      })
      .catch((err) => {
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
    return (
      entry?.meta ||
      AVAILABLE_LOCALES.find((l) => l.code === langCode) ||
      AVAILABLE_LOCALES.find((l) => l.code === 'en') ||
      AVAILABLE_LOCALES[0]
    )
  }

  public getAvailableLocales(): LocaleInfo[] {
    return Array.from(this.locales.values()).map((e) => e.meta)
  }

  public setLanguage(lang: SupportedLanguage | string): void {
    let targetLang = lang
    if (!this.locales.has(targetLang)) {
      console.warn(`Locale '${targetLang}' is not registered, defaulting to 'en'`)
      targetLang = 'en'
    }

    const entry = this.locales.get(targetLang)
    const needsLazyLoad = Boolean(entry && !entry.loaded && LOCALE_LOADERS[targetLang])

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
    this.listeners.forEach((cb) => {
      try {
        cb(lang)
      } catch (err) {
        console.error('Error in language change listener:', err)
      }
    })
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
      val = this.resolvePath(currentTranslations, path)
      if (val === undefined) {
        val = this.resolvePath(fallbackTranslations, path)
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
      return this.interpolate(val, params)
    }
    return String(val)
  }

  private interpolate(template: string, params: Record<string, string | number>): string {
    let result = template
    for (const [key, value] of Object.entries(params)) {
      let regex = this.paramRegexCache.get(key)
      if (!regex) {
        regex = new RegExp(`\\{${key}\\}`, 'g')
        this.paramRegexCache.set(key, regex)
      }
      result = result.replace(regex, String(value))
    }
    return result
  }

  private resolvePath(obj: unknown, path: string): unknown {
    if (!obj || typeof obj !== 'object') {
      return undefined
    }
    let curr: unknown = obj
    for (const part of path.split('.')) {
      if (curr === undefined || curr === null || typeof curr !== 'object') {
        return undefined
      }
      curr = (curr as Record<string, unknown>)[part]
    }
    return curr
  }

  public formatNumber(value: number, options?: Intl.NumberFormatOptions): string {
    const bcp47 = BCP47_LOCALE_MAP[this.currentLang] || this.currentLang || 'en-US'
    const cacheKey = options ? `${bcp47}:${JSON.stringify(options)}` : bcp47
    let formatter = this.numberFormatCache.get(cacheKey)
    if (!formatter) {
      try {
        formatter = new Intl.NumberFormat(bcp47, options)
      } catch {
        formatter = new Intl.NumberFormat('en-US', options)
      }
      this.numberFormatCache.set(cacheKey, formatter)
    }
    return formatter.format(value)
  }

  private getLoadedTranslations(lang: string): TranslationSchema | undefined {
    const entry = this.locales.get(lang)
    return entry?.loaded ? entry.translations : undefined
  }

  private getCatalogEntry(
    section: 'bodies' | 'spacecraft' | 'comets' | 'constellations' | 'stars',
    canonicalName: string,
    aliases: Record<string, string[]> = {},
  ): ItemTranslation | undefined {
    const currentMap = this.getLoadedTranslations(this.currentLang)?.[section] as
      Record<string, ItemTranslation> | undefined
    const current = resolveWithAliases(currentMap, canonicalName, aliases)
    if (current) {
      return current
    }
    const fallbackMap = this.getLoadedTranslations('en')?.[section] as
      Record<string, ItemTranslation> | undefined
    return resolveWithAliases(fallbackMap, canonicalName, aliases)
  }

  public getBodyName(canonicalName: string): string {
    return (
      this.getLoadedTranslations(this.currentLang)?.bodies?.[canonicalName]?.name ||
      this.getLoadedTranslations('en')?.bodies?.[canonicalName]?.name ||
      canonicalName
    )
  }

  public getBodyDescription(canonicalName: string, fallbackDesc?: string): string {
    return (
      this.getLoadedTranslations(this.currentLang)?.bodies?.[canonicalName]?.description ||
      this.getLoadedTranslations('en')?.bodies?.[canonicalName]?.description ||
      fallbackDesc ||
      ''
    )
  }

  public getSpacecraftName(canonicalName: string): string {
    return (
      this.getCatalogEntry('spacecraft', canonicalName, SPACECRAFT_ALIASES)?.name || canonicalName
    )
  }

  public getSpacecraftDescription(canonicalName: string, fallbackDesc?: string): string {
    return (
      this.getCatalogEntry('spacecraft', canonicalName, SPACECRAFT_ALIASES)?.description ||
      fallbackDesc ||
      ''
    )
  }

  public getCometName(canonicalName: string): string {
    return this.getCatalogEntry('comets', canonicalName, COMET_ALIASES)?.name || canonicalName
  }

  public getCometDescription(canonicalName: string, fallbackDesc?: string): string {
    return (
      this.getCatalogEntry('comets', canonicalName, COMET_ALIASES)?.description ||
      fallbackDesc ||
      ''
    )
  }

  public getConstellationName(canonicalName: string): string {
    return (
      this.getCatalogEntry('constellations', canonicalName, CONSTELLATION_ALIASES)?.name ||
      canonicalName
    )
  }

  public getConstellationDescription(canonicalName: string, fallbackDesc?: string): string {
    return (
      this.getCatalogEntry('constellations', canonicalName, CONSTELLATION_ALIASES)?.description ||
      fallbackDesc ||
      ''
    )
  }

  public getConstellationFamily(canonicalName: string, fallbackFamily?: string): string {
    const current = resolveWithAliases(
      this.getLoadedTranslations(this.currentLang)?.constellations,
      canonicalName,
      CONSTELLATION_ALIASES,
    )
    if (current?.family) {
      return current.family
    }
    const fallback = resolveWithAliases(
      this.getLoadedTranslations('en')?.constellations,
      canonicalName,
      CONSTELLATION_ALIASES,
    )
    return fallback?.family || fallbackFamily || ''
  }

  public getStarName(canonicalName: string): string {
    return this.getCatalogEntry('stars', canonicalName)?.name || canonicalName
  }

  public getStarDescription(canonicalName: string, fallbackDesc?: string): string {
    return this.getCatalogEntry('stars', canonicalName)?.description || fallbackDesc || ''
  }

  /**
   * Resolves a localized display name across all celestial catalogs without
   * masking misses behind truthy English fallbacks.
   */
  public getLocalizedName(canonicalName: string, categoryHint?: string): string {
    if (!canonicalName) {
      return ''
    }
    const lookupSection = (
      section: 'bodies' | 'spacecraft' | 'comets' | 'constellations' | 'stars',
      aliases?: Record<string, string[]>,
    ): string | undefined => this.getCatalogEntry(section, canonicalName, aliases)?.name

    if (categoryHint === 'Spacecraft') {
      return lookupSection('spacecraft', SPACECRAFT_ALIASES) || canonicalName
    }
    if (categoryHint === 'Comet') {
      return lookupSection('comets', COMET_ALIASES) || canonicalName
    }
    if (categoryHint === 'Constellation') {
      return lookupSection('constellations', CONSTELLATION_ALIASES) || canonicalName
    }
    if (categoryHint === 'Star' && canonicalName !== 'Sun') {
      return lookupSection('stars') || lookupSection('bodies') || canonicalName
    }

    return (
      lookupSection('bodies') ||
      lookupSection('stars') ||
      lookupSection('constellations', CONSTELLATION_ALIASES) ||
      lookupSection('comets', COMET_ALIASES) ||
      lookupSection('spacecraft', SPACECRAFT_ALIASES) ||
      canonicalName
    )
  }

  public getMonths(): string[] {
    const entry = this.getLoadedTranslations(this.currentLang)?.datepicker?.months
    if (Array.isArray(entry) && entry.length === 12) {
      return entry
    }
    return this.locales.get('en')!.translations.datepicker.months
  }

  public getWeekdays(): string[] {
    const entry = this.getLoadedTranslations(this.currentLang)?.datepicker?.weekdays
    if (Array.isArray(entry) && entry.length === 7) {
      return entry
    }
    return this.locales.get('en')!.translations.datepicker.weekdays
  }

  public resolvePopup(identifier: string): { titleKey: string; descKey: string } | undefined {
    if (!identifier) {
      return undefined
    }
    const clean = identifier.trim()
    if (clean === 'popups.trueScaleTitle' || clean === 'trueScaleTitle' || clean === 'trueScale') {
      return { titleKey: 'popups.trueScaleTitle', descKey: 'popups.trueScaleDesc' }
    }
    if (clean === 'popups.meteorsTitle' || clean === 'meteorsTitle' || clean === 'meteors') {
      return { titleKey: 'popups.meteorsTitle', descKey: 'popups.meteorsDesc' }
    }

    const lowerClean = clean.toLowerCase()
    for (const localeData of this.locales.values()) {
      if (!localeData.loaded || !localeData.translations.popups) {
        continue
      }
      const { trueScaleTitle, trueScaleDesc, meteorsTitle, meteorsDesc } =
        localeData.translations.popups
      if (
        trueScaleTitle?.toLowerCase() === lowerClean ||
        trueScaleDesc?.toLowerCase() === lowerClean
      ) {
        return { titleKey: 'popups.trueScaleTitle', descKey: 'popups.trueScaleDesc' }
      }
      if (meteorsTitle?.toLowerCase() === lowerClean || meteorsDesc?.toLowerCase() === lowerClean) {
        return { titleKey: 'popups.meteorsTitle', descKey: 'popups.meteorsDesc' }
      }
    }
    return undefined
  }

  public getPopupTitle(keyOrName: string): string {
    const resolved = this.resolvePopup(keyOrName)
    return resolved ? this.t(resolved.titleKey) : this.t(keyOrName)
  }

  public getPopupDescription(keyOrName: string, fallbackDesc?: string): string {
    const resolved = this.resolvePopup(keyOrName)
    if (resolved) {
      return this.t(resolved.descKey)
    }
    return fallbackDesc ? this.t(fallbackDesc) : ''
  }
}

export const i18n = new I18nManager()
