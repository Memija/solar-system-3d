import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { NOT_FOUND_TRANSLATIONS } from '../../i18n/not-found-locales'
import type { SupportedLanguage } from '../../i18n/types'
import { NotFoundPage } from './NotFoundPage'

describe('NotFoundPage', () => {
  beforeEach(() => {
    window.localStorage.clear()
    document.body.innerHTML = ''
    document.documentElement.lang = 'en'
    document.title = 'Solar System'
  })

  afterEach(() => {
    vi.restoreAllMocks()
    document.body.innerHTML = ''
    window.localStorage.clear()
  })

  it('renders complete 404 markup when mounted dynamically and cleans up on dispose', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)

    const page = new NotFoundPage({
      container,
      baseUrl: '/solar-system-3d/',
      requestedPath: '/solar-system-3d/planets/planet-nine',
      initialLanguage: 'en',
    })

    const root = page.getElement()
    expect(container.querySelector('#not-found-page')).toBe(root)
    expect(root.querySelector('[data-nf-i18n="heading"]')?.textContent).toBe(
      'Uncharted Coordinates',
    )
    expect(root.querySelector('[data-nf-path]')?.textContent).toBe(
      '/solar-system-3d/planets/planet-nine',
    )
    expect(root.querySelector<HTMLAnchorElement>('[data-nf-home]')?.getAttribute('href')).toBe(
      '/solar-system-3d/',
    )
    expect(
      root.querySelector<HTMLAnchorElement>('[data-nf-brand-link]')?.getAttribute('href'),
    ).toBe('/solar-system-3d/')

    // Dispose is idempotent and removes dynamically created root
    page.dispose()
    page.dispose()
    expect(document.getElementById('not-found-page')).toBeNull()

    // Post-dispose setLanguage is a safe no-op
    page.setLanguage('de')
    expect(page.getLanguage()).toBe('en')
  })

  it('hydrates an existing #not-found-page element in place without removing it on dispose', () => {
    const host = document.createElement('div')
    host.id = 'not-found-page'
    host.className = 'not-found-page'
    host.innerHTML = `
      <a data-nf-brand-link href="/"></a>
      <div class="nf-lang-switcher">
        <button type="button" data-nf-lang-btn>
          <span class="nf-lang-flag-current"></span>
          <span class="nf-lang-code">en</span>
        </button>
        <div data-nf-lang-menu hidden></div>
      </div>
      <h1 data-nf-i18n="heading">Placeholder</h1>
      <code data-nf-path>/</code>
      <nav class="nf-actions" aria-label="Recovery navigation">
        <a data-nf-home href="/">Home</a>
        <button type="button" data-nf-back>Back</button>
      </nav>
    `
    document.body.appendChild(host)

    const page = new NotFoundPage({
      baseUrl: '/solar-system-3d/',
      requestedPath: '/solar-system-3d/lost/sector',
      initialLanguage: 'de',
    })

    expect(page.getElement()).toBe(host)
    expect(host.querySelector('[data-nf-i18n="heading"]')?.textContent).toBe(
      'Unkartierte Koordinaten',
    )
    expect(host.querySelector('.nf-actions')?.getAttribute('aria-label')).toBe(
      NOT_FOUND_TRANSLATIONS.de.recoveryNavAriaLabel,
    )
    expect(host.querySelector('[data-nf-path]')?.textContent).toBe('/solar-system-3d/lost/sector')
    expect(host.querySelector('[data-nf-home]')?.getAttribute('href')).toBe('/solar-system-3d/')

    page.dispose()
    expect(document.getElementById('not-found-page')).toBe(host)
  })

  it('renders requestedPath and baseUrl safely without HTML injection (XSS protection)', () => {
    const maliciousPath = '/solar-system-3d/<img src=x onerror=window.__xss=1>'
    const page = new NotFoundPage({
      baseUrl: '"><script>window.__xss=2</script>',
      requestedPath: maliciousPath,
      initialLanguage: 'en',
    })

    const root = page.getElement()
    const pathEl = root.querySelector<HTMLElement>('[data-nf-path]')
    expect(pathEl?.textContent).toBe(maliciousPath)
    expect(pathEl?.querySelector('img')).toBeNull()
    expect(root.querySelector('script')).toBeNull()
    expect((window as Window & { __xss?: unknown }).__xss).toBeUndefined()

    page.dispose()
  })

  it('validates initialLanguage and setLanguage inputs and falls back safely', () => {
    window.localStorage.setItem('solar-system-3d', JSON.stringify({ language: 'pl' }))
    const page = new NotFoundPage({
      baseUrl: '/solar-system-3d/',
      requestedPath: '',
      initialLanguage: 'unsupported' as SupportedLanguage,
    })

    expect(page.getLanguage()).toBe('pl')
    expect(page.getElement().querySelector('[data-nf-path]')?.textContent).toBe('/')

    page.setLanguage('invalid-locale')
    expect(page.getLanguage()).toBe('en')
    expect(document.documentElement.lang).toBe('en')

    page.dispose()
  })

  it('switches languages interactively, updates title/lang/ARIA/flags, and persists choice', () => {
    const page = new NotFoundPage({
      baseUrl: '/solar-system-3d/',
      requestedPath: '/solar-system-3d/missing',
      initialLanguage: 'en',
    })

    const root = page.getElement()
    const langBtn = root.querySelector<HTMLButtonElement>('[data-nf-lang-btn]')!
    const langMenu = root.querySelector<HTMLElement>('[data-nf-lang-menu]')!

    expect(langMenu.hidden).toBe(true)
    expect(langBtn.getAttribute('aria-expanded')).toBe('false')

    langBtn.click()
    expect(langMenu.hidden).toBe(false)
    expect(langBtn.getAttribute('aria-expanded')).toBe('true')

    const flagImgs = Array.from(langMenu.querySelectorAll<HTMLImageElement>('.nf-lang-flag-img'))
    expect(flagImgs).toHaveLength(6)
    expect(
      flagImgs.every((img) => img.getAttribute('src')?.startsWith('/solar-system-3d/flags/')),
    ).toBe(true)

    const srItem = langMenu.querySelector<HTMLButtonElement>('[data-lang="sr"]')!
    srItem.click()

    expect(page.getLanguage()).toBe('sr')
    expect(root.querySelector('.nf-lang-code')?.textContent).toBe('sr')
    expect(document.documentElement.lang).toBe('sr')
    expect(document.title).toContain('Неуцртане координате')
    expect(root.querySelector('[data-nf-i18n="heading"]')?.textContent).toBe('Неуцртане координате')
    expect(root.querySelector('[data-nf-i18n="returnHome"]')?.textContent).toBe(
      'Повратак у опсерваторију',
    )
    expect(root.querySelector('.nf-actions')?.getAttribute('aria-label')).toBe(
      NOT_FOUND_TRANSLATIONS.sr.recoveryNavAriaLabel,
    )
    expect(langMenu.hidden).toBe(true)

    const saved = JSON.parse(window.localStorage.getItem('solar-system-3d') || '{}')
    expect(saved.language).toBe('sr')

    page.dispose()
  })

  it('invokes navigation callbacks for brand link, return-home, and go-back actions and supports default back behavior', () => {
    const onHome = vi.fn()
    const onBack = vi.fn()
    const page = new NotFoundPage({
      baseUrl: '/solar-system-3d/',
      requestedPath: '/solar-system-3d/void',
      initialLanguage: 'en',
      onNavigateHome: onHome,
      onNavigateBack: onBack,
    })

    page.getElement().querySelector<HTMLAnchorElement>('[data-nf-home]')!.click()
    page.getElement().querySelector<HTMLAnchorElement>('[data-nf-brand-link]')!.click()
    expect(onHome).toHaveBeenCalledTimes(2)
    expect(onHome).toHaveBeenNthCalledWith(1, '/solar-system-3d/')
    expect(onHome).toHaveBeenNthCalledWith(2, '/solar-system-3d/')

    page.getElement().querySelector<HTMLButtonElement>('[data-nf-back]')!.click()
    expect(onBack).toHaveBeenCalledTimes(1)
    page.dispose()

    // Default go-back behavior without onNavigateBack: uses history.back() when history.length > 1
    const backSpy = vi.spyOn(window.history, 'back').mockImplementation(() => {})
    const lengthDescriptor = Object.getOwnPropertyDescriptor(window.history, 'length')
    Object.defineProperty(window.history, 'length', { value: 3, configurable: true })

    const defaultPage = new NotFoundPage({
      baseUrl: '/solar-system-3d/',
      initialLanguage: 'en',
    })
    defaultPage.getElement().querySelector<HTMLButtonElement>('[data-nf-back]')!.click()
    expect(backSpy).toHaveBeenCalledTimes(1)

    // Falls back to window.location.assign(baseUrl) when history.length <= 1
    Object.defineProperty(window.history, 'length', { value: 1, configurable: true })
    const assignSpy = vi.fn()
    const originalLocation = window.location
    Object.defineProperty(window, 'location', {
      value: { ...originalLocation, assign: assignSpy },
      configurable: true,
    })
    try {
      defaultPage.getElement().querySelector<HTMLButtonElement>('[data-nf-back]')!.click()
      expect(assignSpy).toHaveBeenCalledWith('/solar-system-3d/')
    } finally {
      Object.defineProperty(window, 'location', { value: originalLocation, configurable: true })
      if (lengthDescriptor) {
        Object.defineProperty(window.history, 'length', lengthDescriptor)
      }
      defaultPage.dispose()
    }
  })

  it('respects prefers-reduced-motion without starting continuous RAF loop', () => {
    const originalMatchMedia = window.matchMedia
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame')

    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }))

    const page = new NotFoundPage({
      baseUrl: '/solar-system-3d/',
      requestedPath: '/solar-system-3d/quiet-space',
      initialLanguage: 'en',
    })

    expect(rafSpy).not.toHaveBeenCalled()

    page.dispose()
    window.matchMedia = originalMatchMedia
  })
})
