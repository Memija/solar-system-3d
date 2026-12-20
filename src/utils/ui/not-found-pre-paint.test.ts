import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  getNotFoundLocaleMeta,
  NOT_FOUND_LOCALES,
  NOT_FOUND_TRANSLATIONS,
} from '../../i18n/not-found-locales'
import { initNotFoundPrePaint } from './not-found-pre-paint'

function mountNotFoundMarkup(): void {
  const en = NOT_FOUND_TRANSLATIONS.en
  document.title = en.pageTitle
  document.body.innerHTML = `
    <div id="not-found-page" class="not-found-page">
      <header class="nf-topbar">
        <a class="nf-brand" data-nf-brand-link href="/solar-system-3d/">
          <span class="nf-brand-title" data-nf-i18n="observatoryName">${en.observatoryName}</span>
          <span class="nf-brand-subtitle" data-nf-i18n="observatorySubtitle">${en.observatorySubtitle}</span>
        </a>
        <div class="nf-lang-switcher">
          <button
            type="button"
            id="nf-lang-btn"
            class="nf-lang-btn"
            data-nf-lang-btn
            aria-label="EN — ${en.languageToggle}"
            title="${en.languageToggle}"
          >
            <span class="nf-lang-flag-current" aria-hidden="true"></span>
            <span class="nf-lang-code">en</span>
          </button>
        </div>
      </header>
      <main class="nf-main">
        <span data-nf-i18n="badge">${en.badge}</span>
        <div class="nf-orrery" role="img" aria-label="${en.orreryAriaLabel}"></div>
        <p data-nf-i18n="eyebrow">${en.eyebrow}</p>
        <h1 data-nf-i18n="heading">${en.heading}</h1>
        <p data-nf-i18n="description">${en.description}</p>
        <span data-nf-i18n="sectorLabel">${en.sectorLabel}</span>
        <code data-nf-path>/</code>
        <span data-nf-i18n="statusLabel">${en.statusLabel}</span>
        <span data-nf-i18n="statusValue">${en.statusValue}</span>
        <span data-nf-i18n="beaconLabel">${en.beaconLabel}</span>
        <span data-nf-i18n="beaconValue">${en.beaconValue}</span>
        <span data-nf-i18n="returnHome">${en.returnHome}</span>
        <span data-nf-i18n="goBack">${en.goBack}</span>
        <nav class="nf-actions" aria-label="${en.recoveryNavAriaLabel}"></nav>
      </main>
    </div>
  `
}

function mockNavigatorLanguage(value: string): void {
  Object.defineProperty(navigator, 'language', {
    value,
    configurable: true,
  })
}

describe('initNotFoundPrePaint', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.lang = 'en'
    mockNavigatorLanguage('en-US')
    window.history.replaceState({}, '', '/solar-system-3d/uncharted?sector=9#drift')
    mountNotFoundMarkup()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    localStorage.clear()
    document.body.innerHTML = ''
    window.history.replaceState({}, '', '/')
  })

  it.each(NOT_FOUND_LOCALES.map((loc) => loc.code))(
    'matches %s locale translations, ARIA labels, and flag asset exactly',
    (code) => {
      localStorage.setItem('solar-system-3d', JSON.stringify({ language: code }))

      initNotFoundPrePaint('/solar-system-3d')

      const expected = NOT_FOUND_TRANSLATIONS[code]
      const meta = getNotFoundLocaleMeta(code)

      expect(document.documentElement.lang).toBe(code)
      expect(document.title).toBe(expected.pageTitle)
      expect(document.querySelector('.nf-lang-code')?.textContent).toBe(code)

      const flagImg = document.querySelector<HTMLImageElement>('.nf-lang-btn-flag')
      expect(flagImg?.getAttribute('src')).toBe(`/solar-system-3d/flags/${meta.flagFile}`)
      expect(flagImg?.alt).toBe('')

      expect(document.querySelector('[data-nf-i18n="observatorySubtitle"]')?.textContent).toBe(
        expected.observatorySubtitle,
      )
      expect(document.querySelector('[data-nf-i18n="badge"]')?.textContent).toBe(expected.badge)
      expect(document.querySelector('[data-nf-i18n="eyebrow"]')?.textContent).toBe(expected.eyebrow)
      expect(document.querySelector('[data-nf-i18n="heading"]')?.textContent).toBe(expected.heading)
      expect(document.querySelector('[data-nf-i18n="description"]')?.textContent).toBe(
        expected.description,
      )
      expect(document.querySelector('[data-nf-i18n="sectorLabel"]')?.textContent).toBe(
        expected.sectorLabel,
      )
      expect(document.querySelector('[data-nf-i18n="statusLabel"]')?.textContent).toBe(
        expected.statusLabel,
      )
      expect(document.querySelector('[data-nf-i18n="statusValue"]')?.textContent).toBe(
        expected.statusValue,
      )
      expect(document.querySelector('[data-nf-i18n="beaconLabel"]')?.textContent).toBe(
        expected.beaconLabel,
      )
      expect(document.querySelector('[data-nf-i18n="beaconValue"]')?.textContent).toBe(
        expected.beaconValue,
      )
      expect(document.querySelector('[data-nf-i18n="returnHome"]')?.textContent).toBe(
        expected.returnHome,
      )
      expect(document.querySelector('[data-nf-i18n="goBack"]')?.textContent).toBe(expected.goBack)
      expect(document.querySelector('.nf-orrery')?.getAttribute('aria-label')).toBe(
        expected.orreryAriaLabel,
      )
      expect(document.querySelector('.nf-actions')?.getAttribute('aria-label')).toBe(
        expected.recoveryNavAriaLabel,
      )
      expect(document.querySelector('[data-nf-lang-btn]')?.getAttribute('aria-label')).toBe(
        `${code.toUpperCase()} — ${expected.languageToggle}`,
      )
      expect(document.querySelector<HTMLElement>('[data-nf-lang-btn]')?.title).toBe(
        expected.languageToggle,
      )
    },
  )

  it('displays the requested path safely using textContent (XSS protection)', () => {
    window.history.replaceState({}, '', '/solar-system-3d/missing?q=1#<img src=x>')
    const expectedPath = `${window.location.pathname}${window.location.search}${window.location.hash}`

    initNotFoundPrePaint('/solar-system-3d/')

    const pathEl = document.querySelector<HTMLElement>('[data-nf-path]')
    expect(pathEl?.textContent).toBe(expectedPath)
    expect(pathEl?.title).toBe(expectedPath)
    expect(pathEl?.querySelector('img')).toBeNull()
  })

  it('rejects prototype keys and unsupported stored languages and falls back to navigator.language', () => {
    localStorage.setItem('solar-system-3d', JSON.stringify({ language: 'toString' }))
    mockNavigatorLanguage('pl-PL')

    initNotFoundPrePaint('/solar-system-3d/')

    expect(document.documentElement.lang).toBe('pl')
    expect(document.querySelector<HTMLImageElement>('.nf-lang-btn-flag')?.getAttribute('src')).toBe(
      '/solar-system-3d/flags/pl.png',
    )
    expect(document.title).toBe(NOT_FOUND_TRANSLATIONS.pl.pageTitle)
  })

  it('falls back to legacy language key when primary preferences contain corrupt JSON', () => {
    localStorage.setItem('solar-system-3d', '{bad-json')
    localStorage.setItem('solar_system_language', 'sr')

    initNotFoundPrePaint()

    expect(document.documentElement.lang).toBe('sr')
    expect(document.querySelector<HTMLImageElement>('.nf-lang-btn-flag')?.getAttribute('src')).toBe(
      '/flags/rs.png',
    )
  })

  it('still detects navigator.language when localStorage throws SecurityError', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError')
    })
    mockNavigatorLanguage('de-CH')

    initNotFoundPrePaint('/solar-system-3d/')

    expect(document.documentElement.lang).toBe('de')
    expect(document.querySelector('[data-nf-i18n="heading"]')?.textContent).toBe(
      NOT_FOUND_TRANSLATIONS.de.heading,
    )
  })

  it.each([
    ['id-ID', 'id'],
    ['bs-BA', 'bs'],
    ['hr-HR', 'bs'],
    ['sh-YU', 'bs'],
    ['cnr-ME', 'bs'],
    ['de-DE', 'de'],
    ['pl-PL', 'pl'],
    ['sr-RS', 'sr'],
    ['ja-JP', 'en'],
  ])('maps browser language %s to %s', (browserLang, expected) => {
    mockNavigatorLanguage(browserLang)

    initNotFoundPrePaint('/solar-system-3d/')

    expect(document.documentElement.lang).toBe(expected)
  })

  it('handles missing DOM nodes cleanly without throwing', () => {
    document.body.innerHTML = ''
    localStorage.setItem('solar-system-3d', JSON.stringify({ language: 'bs' }))

    expect(() => initNotFoundPrePaint('/solar-system-3d/')).not.toThrow()
    expect(document.documentElement.lang).toBe('bs')
    expect(document.title).toBe(NOT_FOUND_TRANSLATIONS.bs.pageTitle)
  })
})
