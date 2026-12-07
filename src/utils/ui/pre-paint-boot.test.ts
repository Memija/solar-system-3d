import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { bs } from '../../i18n/locales/bs'
import { de } from '../../i18n/locales/de'
import { en } from '../../i18n/locales/en'
import { id } from '../../i18n/locales/id'
import { pl } from '../../i18n/locales/pl'
import { sr } from '../../i18n/locales/sr'
import type { TranslationSchema } from '../../i18n/types'
import { initPrePaintBoot } from './pre-paint-boot'

const ALL_LOCALES: Record<string, TranslationSchema> = { en, bs, de, id, pl, sr }

function mountLoadingMarkup(): void {
  document.body.innerHTML = `
    <div id="loading-screen" class="loading-screen">
      <div class="loading-badge">
        <span class="status-live-dot" aria-hidden="true"></span>
        <span>Observatory Boot</span>
      </div>
      <h1 class="loading-title">Solar System</h1>
      <p class="loading-subtitle">Deep Space Astronomical Observatory</p>
      <div class="loading-status-text">Initializing observatory core...</div>
      <div class="loading-progress-bar"></div>
      <span class="loading-percentage">0%</span>
      <span class="loading-subsystems">Standby</span>
    </div>
  `
}

function mockNavigatorLanguage(value: string): void {
  Object.defineProperty(navigator, 'language', {
    value,
    configurable: true,
  })
}

describe('initPrePaintBoot', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    localStorage.clear()
    delete window.loadingScreenInitialized
    document.documentElement.lang = 'en'
    mockNavigatorLanguage('en-US')
    mountLoadingMarkup()
  })

  afterEach(() => {
    vi.clearAllTimers()
    vi.useRealTimers()
    vi.restoreAllMocks()
    localStorage.clear()
    delete window.loadingScreenInitialized
    document.body.innerHTML = ''
  })

  it.each(Object.entries(ALL_LOCALES))(
    'matches %s locale loading translations exactly and ramps progress cleanly to 22%%',
    (code, schema) => {
      localStorage.setItem('solar-system-3d', JSON.stringify({ language: code }))

      initPrePaintBoot()

      expect(document.documentElement.lang).toBe(code)
      expect(document.querySelector('.loading-badge span:last-child')?.textContent).toBe(
        schema.loading.boot,
      )
      expect(document.querySelector('.loading-subtitle')?.textContent).toBe(schema.loading.subtitle)
      expect(document.querySelector('.loading-status-text')?.textContent).toBe(schema.loading.core)
      expect(document.querySelector('.loading-subsystems')?.textContent).toBe(
        schema.loading.standby,
      )

      vi.advanceTimersByTime(35 * 19)

      const pBar = document.querySelector<HTMLElement>('.loading-progress-bar')
      expect(pBar?.style.width).toBe('22%')
      expect(document.querySelector('.loading-percentage')?.textContent).toBe('22%')
      expect(document.querySelector('.loading-subsystems')?.textContent).toBe(
        schema.loading.connecting,
      )
      expect(vi.getTimerCount()).toBe(0)
    },
  )

  it('rejects unsupported and prototype-key stored languages and falls back to navigator.language', () => {
    localStorage.setItem('solar-system-3d', JSON.stringify({ language: 'toString' }))
    mockNavigatorLanguage('pl-PL')

    initPrePaintBoot()

    expect(document.documentElement.lang).toBe('pl')
    expect(document.querySelector('.loading-badge span:last-child')?.textContent).toBe(
      pl.loading.boot,
    )
  })

  it('falls back to legacy language key when primary preferences contain corrupt JSON', () => {
    localStorage.setItem('solar-system-3d', '{invalid-json')
    localStorage.setItem('solar_system_language', 'sr')

    initPrePaintBoot()

    expect(document.documentElement.lang).toBe('sr')
    expect(document.querySelector('.loading-badge span:last-child')?.textContent).toBe(
      sr.loading.boot,
    )
  })

  it('still detects navigator.language when localStorage throws SecurityError', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError')
    })
    mockNavigatorLanguage('de-AT')

    initPrePaintBoot()

    expect(document.documentElement.lang).toBe('de')
    expect(document.querySelector('.loading-badge span:last-child')?.textContent).toBe(
      de.loading.boot,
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
    ['fr-FR', 'en'],
  ])('maps browser language %s to %s', (browserLang, expected) => {
    mockNavigatorLanguage(browserLang)

    initPrePaintBoot()

    expect(document.documentElement.lang).toBe(expected)
  })

  it('stops interval immediately when window.loadingScreenInitialized becomes true', () => {
    initPrePaintBoot()

    vi.advanceTimersByTime(35 * 3)
    expect(document.querySelector('.loading-percentage')?.textContent).toBe('4%')

    window.loadingScreenInitialized = true
    vi.advanceTimersByTime(35)

    expect(vi.getTimerCount()).toBe(0)
    expect(document.querySelector('.loading-percentage')?.textContent).toBe('4%')
  })

  it('handles missing loading markup gracefully without throwing or scheduling timers', () => {
    document.body.innerHTML = ''

    expect(() => initPrePaintBoot()).not.toThrow()
    expect(vi.getTimerCount()).toBe(0)
  })
})
