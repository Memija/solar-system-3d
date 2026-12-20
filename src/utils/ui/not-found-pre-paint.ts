/**
 * Pre-paint localization, flag rendering, and requested-path display for 404.html.
 *
 * Inlined and minified into 404.html by Vite (`prePaintBootPlugin`) as a classic
 * synchronous script so the 404 observatory page paints localized copy before module bundles load.
 * Must stay free of runtime imports so it can execute standalone before ES modules load.
 */

export interface NotFoundPrePaintStrings {
  readonly title: string
  readonly observatorySubtitle: string
  readonly badge: string
  readonly eyebrow: string
  readonly heading: string
  readonly description: string
  readonly sectorLabel: string
  readonly statusLabel: string
  readonly statusValue: string
  readonly beaconLabel: string
  readonly beaconValue: string
  readonly returnHome: string
  readonly goBack: string
  readonly languageToggle: string
  readonly orreryAriaLabel: string
  readonly recoveryNavAriaLabel: string
}

export function initNotFoundPrePaint(baseUrl: string = '/'): void {
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`

  const reqPath = `${window.location.pathname || '/'}${window.location.search}${window.location.hash}`
  const pathEl = document.querySelector<HTMLElement>('[data-nf-path]')
  if (pathEl) {
    pathEl.textContent = reqPath
    pathEl.title = reqPath
  }

  const flags: Record<string, string> = {
    en: 'gb.png',
    id: 'id.png',
    bs: 'ba.png',
    de: 'de.png',
    pl: 'pl.png',
    sr: 'rs.png',
  }

  const isSupported = (code: unknown): code is string =>
    typeof code === 'string' && Object.prototype.hasOwnProperty.call(flags, code)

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
      const legacy = localStorage.getItem('solar_system_language')
      if (isSupported(legacy)) {
        lang = legacy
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

  const codeEl = document.querySelector('.nf-lang-code')
  if (codeEl) {
    codeEl.textContent = lang
  }

  const flagWrap = document.querySelector('.nf-lang-flag-current')
  if (flagWrap) {
    const img = document.createElement('img')
    img.className = 'nf-lang-btn-flag'
    img.src = `${normalizedBase}flags/${flags[lang]}`
    img.alt = ''
    img.width = 18
    img.height = 12
    flagWrap.replaceChildren(img)
  }

  const dict: Record<string, NotFoundPrePaintStrings> = {
    bs: {
      title: '404 — Neucrtane koordinate | Solar System',
      observatorySubtitle: 'Astronomski opservatorij dubokog svemira',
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
      orreryAriaLabel: 'Telemetrijski dijagram orbitalne anomalije za nepoznatu putanju',
      recoveryNavAriaLabel: 'Navigacija za povratak',
    },
    de: {
      title: '404 — Unkartierte Koordinaten | Solar System',
      observatorySubtitle: 'Astronomisches Tiefenraum-Observatorium',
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
      orreryAriaLabel: 'Telemetriediagramm einer Orbitalanomalie außerhalb bekannter Bahnen',
      recoveryNavAriaLabel: 'Wiederherstellungsnavigation',
    },
    id: {
      title: '404 — Koordinat Tak Terpetakan | Solar System',
      observatorySubtitle: 'Observatorium Astronomi Luar Angkasa',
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
      orreryAriaLabel: 'Diagram telemetri anomali orbit untuk lintasan tak dikenal',
      recoveryNavAriaLabel: 'Navigasi pemulihan',
    },
    pl: {
      title: '404 — Nieznane współrzędne | Solar System',
      observatorySubtitle: 'Astronomiczne obserwatorium głębokiego kosmosu',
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
      orreryAriaLabel: 'Diagram telemetrii anomalii orbitalnej dla nieznanej trajektorii',
      recoveryNavAriaLabel: 'Nawigacja powrotna',
    },
    sr: {
      title: '404 — Неуцртане координате | Solar System',
      observatorySubtitle: 'Астрономска опсерваторија дубоког свемира',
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
      orreryAriaLabel: 'Телеметријски дијаграм орбиталне аномалије за непознату путању',
      recoveryNavAriaLabel: 'Навигација за повратак',
    },
  }

  if (!Object.prototype.hasOwnProperty.call(dict, lang)) {
    return
  }

  const t = dict[lang]
  document.title = t.title

  const textFields: ReadonlyArray<readonly [keyof NotFoundPrePaintStrings, string]> = [
    ['observatorySubtitle', t.observatorySubtitle],
    ['badge', t.badge],
    ['eyebrow', t.eyebrow],
    ['heading', t.heading],
    ['description', t.description],
    ['sectorLabel', t.sectorLabel],
    ['statusLabel', t.statusLabel],
    ['statusValue', t.statusValue],
    ['beaconLabel', t.beaconLabel],
    ['beaconValue', t.beaconValue],
    ['returnHome', t.returnHome],
    ['goBack', t.goBack],
  ]

  for (const [key, value] of textFields) {
    const el = document.querySelector(`[data-nf-i18n="${key}"]`)
    if (el) {
      el.textContent = value
    }
  }

  const orrery = document.querySelector('.nf-orrery')
  if (orrery) {
    orrery.setAttribute('aria-label', t.orreryAriaLabel)
  }

  const actionsNav = document.querySelector('.nf-actions')
  if (actionsNav) {
    actionsNav.setAttribute('aria-label', t.recoveryNavAriaLabel)
  }

  const langBtn = document.querySelector<HTMLElement>('[data-nf-lang-btn]')
  if (langBtn) {
    langBtn.title = t.languageToggle
    langBtn.setAttribute('aria-label', `${lang.toUpperCase()} — ${t.languageToggle}`)
  }
}
