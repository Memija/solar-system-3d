import {
  detectNotFoundLanguage,
  isSupportedNotFoundLanguage,
  NOT_FOUND_TRANSLATIONS,
  persistNotFoundLanguage,
} from '../../i18n/not-found-locales'
import type { SupportedLanguage } from '../../i18n/types'
import type { NotFoundPageOptions } from '../../types'
import { normalizeBaseUrl } from '../../utils/routing/route-utils'
import { NotFoundLanguageMenu } from './NotFoundLanguageMenu'
import { NotFoundStarfield } from './NotFoundStarfield'
import { createNotFoundMarkup } from './NotFoundTemplate'

import '../../styles/_not-found.scss'

export type { NotFoundPageOptions }

export class NotFoundPage {
  private readonly root: HTMLElement
  private readonly ownsRoot: boolean = false
  private readonly baseUrl: string
  private readonly requestedPath: string
  private currentLang: SupportedLanguage
  private readonly onNavigateHome?: (url: string) => void
  private readonly onNavigateBack?: () => void

  private starfield: NotFoundStarfield | null = null
  private languageMenu: NotFoundLanguageMenu | null = null
  private readonly reducedMotion: boolean = false
  private isDisposed: boolean = false

  private canvas: HTMLCanvasElement | null = null
  private brandLink: HTMLAnchorElement | null = null
  private homeLink: HTMLAnchorElement | null = null
  private backButton: HTMLButtonElement | null = null

  private readonly cleanupFns: Array<() => void> = []

  constructor(options: NotFoundPageOptions = {}) {
    const defaultBase =
      typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL
        ? import.meta.env.BASE_URL
        : '/'

    this.baseUrl = normalizeBaseUrl(options.baseUrl ?? defaultBase)
    this.requestedPath =
      options.requestedPath ??
      `${window.location.pathname}${window.location.search}${window.location.hash}`
    this.currentLang = isSupportedNotFoundLanguage(options.initialLanguage)
      ? options.initialLanguage
      : detectNotFoundLanguage()
    this.onNavigateHome = options.onNavigateHome
    this.onNavigateBack = options.onNavigateBack

    this.reducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const existingRoot = options.container
      ? options.container.querySelector<HTMLElement>('#not-found-page')
      : document.getElementById('not-found-page')

    if (existingRoot) {
      this.root = existingRoot
      this.ownsRoot = false
    } else {
      this.root = createNotFoundMarkup()
      this.ownsRoot = true
      const targetParent = options.container ?? document.body
      targetParent.appendChild(this.root)
    }

    this.bindElements()
    this.languageMenu = new NotFoundLanguageMenu({
      container: this.root.querySelector<HTMLElement>('.nf-lang-switcher'),
      button: this.root.querySelector<HTMLButtonElement>('[data-nf-lang-btn]'),
      dropdown: this.root.querySelector<HTMLElement>('[data-nf-lang-menu]'),
      baseUrl: this.baseUrl,
      initialLanguage: this.currentLang,
      onSelect: (lang) => this.setLanguage(lang),
    })
    this.applyRequestedPath()
    this.applyHomeHref()
    this.applyTranslations(this.currentLang)
    this.bindNavigationEvents()
    if (this.canvas) {
      this.starfield = new NotFoundStarfield(this.canvas, this.reducedMotion)
    }
  }

  public getElement(): HTMLElement {
    return this.root
  }

  public getLanguage(): SupportedLanguage {
    return this.currentLang
  }

  public setLanguage(lang: SupportedLanguage | string): void {
    if (this.isDisposed) {
      return
    }
    const resolved: SupportedLanguage = isSupportedNotFoundLanguage(lang) ? lang : 'en'
    this.currentLang = resolved
    persistNotFoundLanguage(resolved)
    this.applyTranslations(resolved)
    this.languageMenu?.setOpen(false)
  }

  public dispose(): void {
    if (this.isDisposed) {
      return
    }
    this.isDisposed = true

    this.languageMenu?.dispose()
    this.languageMenu = null

    this.starfield?.dispose()
    this.starfield = null

    while (this.cleanupFns.length > 0) {
      this.cleanupFns.pop()?.()
    }

    if (this.ownsRoot && this.root.parentNode) {
      this.root.parentNode.removeChild(this.root)
    }

    this.canvas = null
    this.brandLink = null
    this.homeLink = null
    this.backButton = null
  }

  private bindElements(): void {
    this.canvas = this.root.querySelector<HTMLCanvasElement>('.nf-starfield')
    this.brandLink = this.root.querySelector<HTMLAnchorElement>('[data-nf-brand-link]')
    this.homeLink = this.root.querySelector<HTMLAnchorElement>('[data-nf-home]')
    this.backButton = this.root.querySelector<HTMLButtonElement>('[data-nf-back]')
  }

  private applyRequestedPath(): void {
    const pathEl = this.root.querySelector<HTMLElement>('[data-nf-path]')
    if (pathEl) {
      const safePath = this.requestedPath || '/'
      pathEl.textContent = safePath
      pathEl.title = safePath
    }
  }

  private applyHomeHref(): void {
    this.homeLink?.setAttribute('href', this.baseUrl)
    this.brandLink?.setAttribute('href', this.baseUrl)
  }

  private applyTranslations(lang: SupportedLanguage): void {
    const t = NOT_FOUND_TRANSLATIONS[lang]

    document.documentElement.lang = lang
    document.title = t.pageTitle

    const textBindings: ReadonlyArray<readonly [string, string]> = [
      ['observatoryName', t.observatoryName],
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

    for (const [key, value] of textBindings) {
      const el = this.root.querySelector<HTMLElement>(`[data-nf-i18n="${key}"]`)
      if (el) {
        el.textContent = value
      }
    }

    const orrery = this.root.querySelector<HTMLElement>('.nf-orrery')
    if (orrery) {
      orrery.setAttribute('aria-label', t.orreryAriaLabel)
    }

    const actionsNav = this.root.querySelector<HTMLElement>('.nf-actions')
    if (actionsNav) {
      actionsNav.setAttribute('aria-label', t.recoveryNavAriaLabel)
    }

    this.languageMenu?.update(lang, t.languageToggle)
  }

  private bindNavigationEvents(): void {
    if (this.onNavigateHome) {
      const onNavigateHome = this.onNavigateHome
      const onHomeClick = (e: MouseEvent) => {
        e.preventDefault()
        onNavigateHome(this.baseUrl)
      }
      for (const link of [this.homeLink, this.brandLink]) {
        if (link) {
          link.addEventListener('click', onHomeClick)
          this.cleanupFns.push(() => link.removeEventListener('click', onHomeClick))
        }
      }
    }

    if (this.backButton) {
      const backButton = this.backButton
      const onBackClick = () => {
        if (this.onNavigateBack) {
          this.onNavigateBack()
          return
        }
        if (window.history.length > 1) {
          window.history.back()
        } else {
          window.location.assign(this.baseUrl)
        }
      }
      backButton.addEventListener('click', onBackClick)
      this.cleanupFns.push(() => backButton.removeEventListener('click', onBackClick))
    }
  }
}
