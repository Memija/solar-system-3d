import { getNotFoundLocaleMeta, NOT_FOUND_LOCALES } from '../../i18n/not-found-locales'
import type { SupportedLanguage } from '../../i18n/types'

export interface NotFoundLanguageMenuOptions {
  container: HTMLElement | null
  button: HTMLButtonElement | null
  dropdown: HTMLElement | null
  baseUrl: string
  initialLanguage: SupportedLanguage
  onSelect: (lang: SupportedLanguage) => void
}

export class NotFoundLanguageMenu {
  private readonly container: HTMLElement | null
  private readonly button: HTMLButtonElement | null
  private readonly dropdown: HTMLElement | null
  private readonly baseUrl: string
  private readonly onSelect: (lang: SupportedLanguage) => void

  private currentLang: SupportedLanguage
  private isOpen: boolean = false
  private isDisposed: boolean = false
  private readonly cleanupFns: Array<() => void> = []

  constructor(options: NotFoundLanguageMenuOptions) {
    this.container = options.container
    this.button = options.button
    this.dropdown = options.dropdown
    this.baseUrl = options.baseUrl
    this.currentLang = options.initialLanguage
    this.onSelect = options.onSelect

    this.renderOptions()
    this.bindEvents()
  }

  public update(lang: SupportedLanguage, toggleLabel: string): void {
    this.currentLang = lang
    const meta = getNotFoundLocaleMeta(lang)

    if (this.button) {
      this.button.title = toggleLabel
      this.button.setAttribute('aria-label', `${lang.toUpperCase()} — ${toggleLabel}`)

      const flagContainer = this.button.querySelector<HTMLElement>('.nf-lang-flag-current')
      const codeEl = this.button.querySelector<HTMLElement>('.nf-lang-code')

      if (flagContainer) {
        const expectedSrc = `${this.baseUrl}flags/${meta.flagFile}`
        const existingImg = flagContainer.querySelector<HTMLImageElement>('img.nf-lang-btn-flag')
        if (!existingImg || existingImg.getAttribute('src') !== expectedSrc) {
          const img = document.createElement('img')
          img.className = 'nf-lang-btn-flag'
          img.src = expectedSrc
          img.alt = ''
          img.width = 18
          img.height = 12
          img.addEventListener('error', () => {
            flagContainer.textContent = meta.flag
          })
          flagContainer.replaceChildren(img)
        }
      }

      if (codeEl) {
        codeEl.textContent = meta.code
      }
    }

    if (this.dropdown) {
      const items = this.dropdown.querySelectorAll<HTMLButtonElement>('.nf-lang-item')
      items.forEach((btn) => {
        const isActive = btn.dataset.lang === lang
        btn.classList.toggle('is-active', isActive)
        btn.setAttribute('aria-selected', isActive ? 'true' : 'false')
      })
    }
  }

  public setOpen(open: boolean): void {
    this.isOpen = open
    this.container?.classList.toggle('is-open', open)
    this.button?.setAttribute('aria-expanded', open ? 'true' : 'false')
    if (this.dropdown) {
      this.dropdown.hidden = !open
    }
  }

  public dispose(): void {
    if (this.isDisposed) {
      return
    }
    this.isDisposed = true
    this.setOpen(false)

    while (this.cleanupFns.length > 0) {
      this.cleanupFns.pop()?.()
    }
  }

  private renderOptions(): void {
    if (!this.dropdown) {
      return
    }

    const fragment = document.createDocumentFragment()
    for (const loc of NOT_FOUND_LOCALES) {
      const item = document.createElement('button')
      item.type = 'button'
      item.className = 'nf-lang-item'
      item.setAttribute('role', 'option')
      item.dataset.lang = loc.code

      const flagWrap = document.createElement('span')
      flagWrap.className = 'nf-lang-flag'
      flagWrap.setAttribute('aria-hidden', 'true')

      const flagImg = document.createElement('img')
      flagImg.className = 'nf-lang-flag-img'
      flagImg.src = `${this.baseUrl}flags/${loc.flagFile}`
      flagImg.alt = ''
      flagImg.width = 22
      flagImg.height = 15
      flagImg.loading = 'lazy'
      flagImg.addEventListener('error', () => {
        flagWrap.textContent = loc.flag
      })
      flagWrap.appendChild(flagImg)

      const label = document.createElement('span')
      label.className = 'nf-lang-label'
      label.textContent = loc.nativeName

      item.append(flagWrap, label)
      fragment.appendChild(item)
    }

    this.dropdown.replaceChildren(fragment)
  }

  private getMenuItems(): HTMLButtonElement[] {
    if (!this.dropdown) {
      return []
    }
    return Array.from(this.dropdown.querySelectorAll<HTMLButtonElement>('.nf-lang-item'))
  }

  private focusMenuOption(focusLast: boolean): void {
    const items = this.getMenuItems()
    if (items.length === 0) {
      return
    }
    if (focusLast) {
      items[items.length - 1].focus()
      return
    }
    const active = items.find((item) => item.dataset.lang === this.currentLang)
    ;(active ?? items[0]).focus()
  }

  private bindEvents(): void {
    if (this.button) {
      const button = this.button
      const onToggle = (e: MouseEvent) => {
        e.stopPropagation()
        this.setOpen(!this.isOpen)
      }
      const onButtonKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault()
          this.setOpen(true)
          this.focusMenuOption(e.key === 'ArrowUp')
        }
      }
      button.addEventListener('click', onToggle)
      button.addEventListener('keydown', onButtonKeyDown)
      this.cleanupFns.push(() => {
        button.removeEventListener('click', onToggle)
        button.removeEventListener('keydown', onButtonKeyDown)
      })
    }

    if (this.dropdown) {
      const dropdown = this.dropdown
      const onMenuClick = (e: MouseEvent) => {
        const target = e.target as Element | null
        const option = target?.closest<HTMLButtonElement>('.nf-lang-item')
        if (!option?.dataset.lang) {
          return
        }
        e.stopPropagation()
        this.onSelect(option.dataset.lang as SupportedLanguage)
        this.button?.focus()
      }
      const onMenuKeyDown = (e: KeyboardEvent) => {
        const items = this.getMenuItems()
        if (items.length === 0) {
          return
        }
        const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement)
        if (e.key === 'ArrowDown') {
          e.preventDefault()
          items[(currentIndex + 1) % items.length].focus()
        } else if (e.key === 'ArrowUp') {
          e.preventDefault()
          items[(currentIndex - 1 + items.length) % items.length].focus()
        } else if (e.key === 'Home') {
          e.preventDefault()
          items[0].focus()
        } else if (e.key === 'End') {
          e.preventDefault()
          items[items.length - 1].focus()
        }
      }
      dropdown.addEventListener('click', onMenuClick)
      dropdown.addEventListener('keydown', onMenuKeyDown)
      this.cleanupFns.push(() => {
        dropdown.removeEventListener('click', onMenuClick)
        dropdown.removeEventListener('keydown', onMenuKeyDown)
      })
    }

    const onDocumentClick = (e: MouseEvent) => {
      if (!this.isOpen) {
        return
      }
      const target = e.target as Node | null
      if (this.container && target && !this.container.contains(target)) {
        this.setOpen(false)
      }
    }
    document.addEventListener('click', onDocumentClick)
    this.cleanupFns.push(() => document.removeEventListener('click', onDocumentClick))

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && this.isOpen) {
        this.setOpen(false)
        this.button?.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    this.cleanupFns.push(() => document.removeEventListener('keydown', onKeyDown))
  }
}
