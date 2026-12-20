import { APP_STORAGE_KEY, LEGACY_LANGUAGE_STORAGE_KEY } from '../config/app-config'
import {
  AVAILABLE_LOCALES,
  DEFAULT_LOCALE,
  detectBrowserLanguage,
  isSupportedLanguage,
} from './locale-meta'
import type { BuiltInLocaleInfo, SupportedLanguage } from './types'

export type NotFoundLocaleMeta = BuiltInLocaleInfo

export interface NotFoundTranslations {
  pageTitle: string
  badge: string
  eyebrow: string
  heading: string
  description: string
  sectorLabel: string
  statusLabel: string
  statusValue: string
  beaconLabel: string
  beaconValue: string
  returnHome: string
  goBack: string
  languageToggle: string
  observatoryName: string
  observatorySubtitle: string
  orreryAriaLabel: string
  recoveryNavAriaLabel: string
}

export const NOT_FOUND_LOCALES: readonly NotFoundLocaleMeta[] = AVAILABLE_LOCALES

export const NOT_FOUND_TRANSLATIONS: Record<SupportedLanguage, NotFoundTranslations> = {
  en: {
    pageTitle: '404 — Uncharted Coordinates | Solar System',
    badge: 'Error 404 • Signal Lost',
    eyebrow: 'Deep Space Telemetry Fault',
    heading: 'Uncharted Coordinates',
    description:
      'The trajectory you requested drifts beyond our charted ephemerides. Re-lock onto the Solar System Observatory to resume orbital navigation.',
    sectorLabel: 'Requested Sector',
    statusLabel: 'Ephemeris Status',
    statusValue: '404 • Off-Chart',
    beaconLabel: 'Nearest Beacon',
    beaconValue: 'Sol System • Earth (1.00 AU)',
    returnHome: 'Return to Observatory',
    goBack: 'Previous Vector',
    languageToggle: 'Change Language',
    observatoryName: 'Solar System',
    observatorySubtitle: 'Deep Space Astronomical Observatory',
    orreryAriaLabel: 'Orbital anomaly telemetry diagram showing an uncharted trajectory',
    recoveryNavAriaLabel: 'Recovery navigation',
  },
  bs: {
    pageTitle: '404 — Neucrtane koordinate | Solar System',
    badge: 'Greška 404 • Signal izgubljen',
    eyebrow: 'Greška telemetrije dubokog svemira',
    heading: 'Neucrtane koordinate',
    description:
      'Putanja koju ste zatražili nalazi se izvan naših ucrtanih efemerida. Vratite se u astronomski opservatorij Sunčevog sistema za nastavak orbitalne navigacije.',
    sectorLabel: 'Zatraženi sektor',
    statusLabel: 'Status efemerida',
    statusValue: '404 • Van mape',
    beaconLabel: 'Najbliži svjetionik',
    beaconValue: 'Sunčev sistem • Zemlja (1,00 AJ)',
    returnHome: 'Povratak u opservatorij',
    goBack: 'Prethodni kurs',
    languageToggle: 'Promijeni jezik',
    observatoryName: 'Solar System',
    observatorySubtitle: 'Astronomski opservatorij dubokog svemira',
    orreryAriaLabel: 'Telemetrijski dijagram orbitalne anomalije za nepoznatu putanju',
    recoveryNavAriaLabel: 'Navigacija za povratak',
  },
  de: {
    pageTitle: '404 — Unkartierte Koordinaten | Solar System',
    badge: 'Fehler 404 • Signal verloren',
    eyebrow: 'Tiefenraum-Telemetriefehler',
    heading: 'Unkartierte Koordinaten',
    description:
      'Die angeforderte Flugbahn liegt außerhalb unserer kartierten Ephemeriden. Kehre zum Sonnensystem-Observatorium zurück, um die orbitale Navigation fortzusetzen.',
    sectorLabel: 'Angeforderter Sektor',
    statusLabel: 'Ephemeriden-Status',
    statusValue: '404 • Unkartiert',
    beaconLabel: 'Nächstes Signal',
    beaconValue: 'Sonnensystem • Erde (1,00 AE)',
    returnHome: 'Zurück zum Observatorium',
    goBack: 'Vorheriger Kurs',
    languageToggle: 'Sprache ändern',
    observatoryName: 'Solar System',
    observatorySubtitle: 'Astronomisches Tiefenraum-Observatorium',
    orreryAriaLabel: 'Telemetriediagramm einer Orbitalanomalie außerhalb bekannter Bahnen',
    recoveryNavAriaLabel: 'Wiederherstellungsnavigation',
  },
  id: {
    pageTitle: '404 — Koordinat Tak Terpetakan | Solar System',
    badge: 'Galat 404 • Sinyal Hilang',
    eyebrow: 'Gangguan Telemetri Luar Angkasa',
    heading: 'Koordinat Tak Terpetakan',
    description:
      'Lintasan yang Anda minta berada di luar efemeris yang terpetakan. Kembali ke Observatorium Tata Surya untuk melanjutkan navigasi orbit.',
    sectorLabel: 'Sektor Diminta',
    statusLabel: 'Status Efemeris',
    statusValue: '404 • Di Luar Peta',
    beaconLabel: 'Suar Terdekat',
    beaconValue: 'Tata Surya • Bumi (1,00 SA)',
    returnHome: 'Kembali ke Observatorium',
    goBack: 'Arah Sebelumnya',
    languageToggle: 'Ubah Bahasa',
    observatoryName: 'Solar System',
    observatorySubtitle: 'Observatorium Astronomi Luar Angkasa',
    orreryAriaLabel: 'Diagram telemetri anomali orbit untuk lintasan tak dikenal',
    recoveryNavAriaLabel: 'Navigasi pemulihan',
  },
  pl: {
    pageTitle: '404 — Nieznane współrzędne | Solar System',
    badge: 'Błąd 404 • Utracono sygnał',
    eyebrow: 'Błąd telemetrii głębokiego kosmosu',
    heading: 'Nieznane współrzędne',
    description:
      'Żądana trajektoria wykracza poza nasze skatalogowane efemerydy. Wróć do Obserwatorium Układu Słonecznego, aby wznowić nawigację orbitalną.',
    sectorLabel: 'Żądany sektor',
    statusLabel: 'Status efemeryd',
    statusValue: '404 • Poza mapą',
    beaconLabel: 'Najbliższa boja',
    beaconValue: 'Układ Słoneczny • Ziemia (1,00 j.a.)',
    returnHome: 'Powrót do obserwatorium',
    goBack: 'Poprzedni kurs',
    languageToggle: 'Zmień język',
    observatoryName: 'Solar System',
    observatorySubtitle: 'Astronomiczne obserwatorium głębokiego kosmosu',
    orreryAriaLabel: 'Diagram telemetrii anomalii orbitalnej dla nieznanej trajektorii',
    recoveryNavAriaLabel: 'Nawigacja powrotna',
  },
  sr: {
    pageTitle: '404 — Неуцртане координате | Solar System',
    badge: 'Грешка 404 • Сигнал изгубљен',
    eyebrow: 'Грешка телеметрије дубоког свемира',
    heading: 'Неуцртане координате',
    description:
      'Путања коју сте затражили налази се изван наших уцртаних ефемерида. Вратите се у астрономску опсерваторију Сунчевог система да наставите орбиталну навигацију.',
    sectorLabel: 'Затражени сектор',
    statusLabel: 'Статус ефемерида',
    statusValue: '404 • Ван мапе',
    beaconLabel: 'Најближи светионик',
    beaconValue: 'Сунчев систем • Земља (1,00 АЈ)',
    returnHome: 'Повратак у опсерваторију',
    goBack: 'Претходни курс',
    languageToggle: 'Промени језик',
    observatoryName: 'Solar System',
    observatorySubtitle: 'Астрономска опсерваторија дубоког свемира',
    orreryAriaLabel: 'Телеметријски дијаграм орбиталне аномалије за непознату путању',
    recoveryNavAriaLabel: 'Навигација за повратак',
  },
}

export const isSupportedNotFoundLanguage = isSupportedLanguage

export function detectNotFoundLanguage(): SupportedLanguage {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(APP_STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as { language?: string } | null
        if (parsed && isSupportedNotFoundLanguage(parsed.language)) {
          return parsed.language
        }
      }
      const legacy = window.localStorage.getItem(LEGACY_LANGUAGE_STORAGE_KEY)
      if (isSupportedNotFoundLanguage(legacy)) {
        return legacy
      }
    }
  } catch {
    // Ignore storage errors (private browsing / restricted environments)
  }

  return detectBrowserLanguage()
}

export function persistNotFoundLanguage(lang: SupportedLanguage): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return
    }
    const raw = window.localStorage.getItem(APP_STORAGE_KEY)
    let parsed: Record<string, unknown> = {}
    if (raw) {
      const candidate: unknown = JSON.parse(raw)
      if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
        parsed = candidate as Record<string, unknown>
      }
    }
    parsed.language = lang
    window.localStorage.setItem(APP_STORAGE_KEY, JSON.stringify(parsed))
  } catch {
    // Ignore storage errors gracefully
  }
}

export function getNotFoundLocaleMeta(lang: SupportedLanguage): NotFoundLocaleMeta {
  return NOT_FOUND_LOCALES.find((l) => l.code === lang) ?? DEFAULT_LOCALE
}
