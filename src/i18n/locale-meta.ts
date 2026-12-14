import type { BuiltInLocaleInfo, LocaleInfo, SupportedLanguage } from './types'

export const FLAG_CODE_MAP: Record<string, string> = {
  en: 'gb.png',
  gb: 'gb.png',
  id: 'id.png',
  bs: 'ba.png',
  ba: 'ba.png',
  de: 'de.png',
  pl: 'pl.png',
  sr: 'rs.png',
  rs: 'rs.png',
}

export const BCP47_LOCALE_MAP: Record<string, string> = {
  en: 'en-US',
  de: 'de-DE',
  bs: 'bs-BA',
  sr: 'sr-RS',
  pl: 'pl-PL',
  id: 'id-ID',
}

export const AVAILABLE_LOCALES: readonly BuiltInLocaleInfo[] = [
  {
    code: 'id',
    label: 'Indonesian',
    nativeName: 'Bahasa Indonesia',
    flag: '🇮🇩',
    flagFile: 'id.png',
  },
  { code: 'bs', label: 'Bosnian', nativeName: 'Bosanski', flag: '🇧🇦', flagFile: 'ba.png' },
  { code: 'de', label: 'German', nativeName: 'Deutsch', flag: '🇩🇪', flagFile: 'de.png' },
  { code: 'en', label: 'English', nativeName: 'English', flag: '🇬🇧', flagFile: 'gb.png' },
  { code: 'pl', label: 'Polish', nativeName: 'Polski', flag: '🇵🇱', flagFile: 'pl.png' },
  { code: 'sr', label: 'Serbian', nativeName: 'Српски', flag: '🇷🇸', flagFile: 'rs.png' },
]

export const DEFAULT_LOCALE: BuiltInLocaleInfo =
  AVAILABLE_LOCALES.find((l) => l.code === 'en') ?? AVAILABLE_LOCALES[0]

const SUPPORTED_LANGUAGE_SET = new Set<string>(AVAILABLE_LOCALES.map((l) => l.code))

export function isSupportedLanguage(code: string | null | undefined): code is SupportedLanguage {
  return typeof code === 'string' && SUPPORTED_LANGUAGE_SET.has(code)
}

export function detectBrowserLanguage(): SupportedLanguage {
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

export const SPACECRAFT_ALIASES: Record<string, string[]> = {
  ISS: ['ISS (International Space Station)', 'International Space Station (ISS)'],
  'ISS (International Space Station)': ['ISS', 'International Space Station (ISS)'],
  JWST: ['James Webb Space Telescope', 'James Webb Space Telescope (JWST)'],
  'James Webb Space Telescope': ['JWST', 'James Webb Space Telescope (JWST)'],
  Cassini: ['Cassini-Huygens'],
  'Cassini-Huygens': ['Cassini'],
}

export const COMET_ALIASES: Record<string, string[]> = {
  'Hale-Bopp': ['Comet Hale-Bopp'],
  'Comet Hale-Bopp': ['Hale-Bopp'],
  "Halley's Comet": ['Halley', 'Comet Halley'],
}

export const CONSTELLATION_ALIASES: Record<string, string[]> = {
  'Ursa Major (Big Dipper)': ['Ursa Major'],
  'Ursa Major': ['Ursa Major (Big Dipper)'],
  'Ursa Minor (Little Dipper)': ['Ursa Minor'],
  'Ursa Minor': ['Ursa Minor (Little Dipper)'],
  'Cygnus (The Swan)': ['Cygnus'],
  Cygnus: ['Cygnus (The Swan)'],
  'Crux (Southern Cross)': ['Crux'],
  Crux: ['Crux (Southern Cross)'],
}

export function getLocaleFlagUrl(localeOrCode: LocaleInfo | string): string {
  const code = typeof localeOrCode === 'string' ? localeOrCode : localeOrCode?.code || 'en'
  const customFile = typeof localeOrCode === 'object' ? localeOrCode?.flagFile : undefined
  const mappedFile = Object.prototype.hasOwnProperty.call(FLAG_CODE_MAP, code)
    ? FLAG_CODE_MAP[code]
    : undefined
  const flagFile = customFile || mappedFile || `${code}.png`
  const base =
    typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL
      ? import.meta.env.BASE_URL.endsWith('/')
        ? import.meta.env.BASE_URL
        : `${import.meta.env.BASE_URL}/`
      : '/'
  return `${base}flags/${flagFile}`
}
