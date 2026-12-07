/**
 * Pre-paint boot localization and initial progress ramp.
 *
 * Inlined and minified into index.html by Vite (`prePaintBootPlugin`) as a classic
 * synchronous script so the loading screen renders localized copy before main bundles execute.
 * Must stay free of runtime imports so it can execute standalone before ES modules load.
 */

export interface PrePaintBootStrings {
  readonly boot: string
  readonly subtitle: string
  readonly core: string
  readonly standby: string
  readonly connecting: string
}

export function initPrePaintBoot(): void {
  const dict: Record<string, PrePaintBootStrings> = {
    en: {
      boot: 'Observatory Boot',
      subtitle: 'Deep Space Astronomical Observatory',
      core: 'Initializing observatory core...',
      standby: 'Standby',
      connecting: 'Connecting',
    },
    bs: {
      boot: 'Pokretanje opservatorije',
      subtitle: 'Astronomski opservatorij dubokog svemira',
      core: 'Inicijalizacija jezgra opservatorije...',
      standby: 'Pripravnost',
      connecting: 'Povezivanje',
    },
    de: {
      boot: 'Observatorium-Start',
      subtitle: 'Astronomisches Tiefenraum-Observatorium',
      core: 'Initialisierung des Observatorium-Kerns...',
      standby: 'Standby',
      connecting: 'Verbinden',
    },
    id: {
      boot: 'Memulai Observatorium',
      subtitle: 'Observatorium Astronomi Luar Angkasa',
      core: 'Menginisialisasi inti observatorium...',
      standby: 'Siaga',
      connecting: 'Menghubungkan',
    },
    pl: {
      boot: 'Rozruch obserwatorium',
      subtitle: 'Astronomiczne obserwatorium głębokiego kosmosu',
      core: 'Inicjalizacja rdzenia obserwatorium...',
      standby: 'Oczekiwanie',
      connecting: 'Łączenie',
    },
    sr: {
      boot: 'Покретање опсерваторије',
      subtitle: 'Астрономска опсерваторија дубоког свемира',
      core: 'Иницијализација језгра опсерваторије...',
      standby: 'Приправност',
      connecting: 'Повезивање',
    },
  }

  const isSupported = (code: unknown): code is string =>
    typeof code === 'string' && Object.prototype.hasOwnProperty.call(dict, code)

  const detectBrowserLang = (raw: string): string => {
    const bl = raw.toLowerCase()
    if (bl.startsWith('id')) {
      return 'id'
    }
    if (bl.startsWith('bs') || bl.startsWith('hr') || bl.startsWith('sh') || bl.startsWith('cnr')) {
      return 'bs'
    }
    if (bl.startsWith('de')) {
      return 'de'
    }
    if (bl.startsWith('pl')) {
      return 'pl'
    }
    if (bl.startsWith('sr')) {
      return 'sr'
    }
    return 'en'
  }

  let lang = 'en'
  let hasExplicit = false

  try {
    const appPrefs = localStorage.getItem('solar-system-3d')
    if (appPrefs) {
      const parsed = JSON.parse(appPrefs) as { language?: unknown } | null
      if (parsed && isSupported(parsed.language)) {
        lang = parsed.language
        hasExplicit = true
      }
    }
  } catch {
    // Ignore storage access or malformed JSON errors
  }

  if (!hasExplicit) {
    try {
      const legacyStored = localStorage.getItem('solar_system_language')
      if (isSupported(legacyStored)) {
        lang = legacyStored
        hasExplicit = true
      }
    } catch {
      // Ignore storage access errors
    }
  }

  if (!hasExplicit && navigator.language) {
    lang = detectBrowserLang(navigator.language)
  }

  document.documentElement.lang = lang

  const t = dict[lang]
  const badge = document.querySelector('.loading-badge span:last-child')
  if (badge) {
    badge.textContent = t.boot
  }
  const sub = document.querySelector('.loading-subtitle')
  if (sub) {
    sub.textContent = t.subtitle
  }
  const sText = document.querySelector('.loading-status-text')
  if (sText) {
    sText.textContent = t.core
  }
  const subText = document.querySelector('.loading-subsystems')
  if (subText) {
    subText.textContent = t.standby
  }

  const pBar = document.querySelector<HTMLElement>('.loading-progress-bar')
  const pText = document.querySelector('.loading-percentage')
  if (!pBar || !pText) {
    return
  }

  let cur = 0
  const maxInitial = 22
  const timer = setInterval(() => {
    if (window.loadingScreenInitialized) {
      clearInterval(timer)
      return
    }
    cur = Math.min(cur + 1.2, maxInitial)
    pBar.style.width = `${cur}%`
    pText.textContent = `${Math.round(cur)}%`
    if (cur > 10 && subText) {
      subText.textContent = t.connecting
    }
    if (cur >= maxInitial) {
      clearInterval(timer)
    }
  }, 35)
}
