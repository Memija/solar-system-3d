import { AVAILABLE_LOCALES, getLocaleFlagUrl, i18n } from '../../../i18n'

export interface UILanguageSwitcherHandle {
  container: HTMLElement
  close: () => void
  updateTranslations: () => void
  dispose: () => void
}

/**
 * Builds the observatory header language switcher button and accessible listbox dropdown.
 */
export function createLanguageSwitcher(
  menuContainer: HTMLElement,
  onOpen?: () => void,
): UILanguageSwitcherHandle {
  const langContainer = document.createElement('div')
  langContainer.className = 'lang-switcher-container'

  const formatLangAria = (): string =>
    `${i18n.currentLanguage.toUpperCase()} — ${i18n.t('ui.languageToggle')}`

  const langBtn = document.createElement('button')
  langBtn.type = 'button'
  langBtn.className = 'hud-icon-btn lang-btn'
  langBtn.id = 'hudLanguageBtn'
  langBtn.title = i18n.t('ui.languageToggle')
  langBtn.setAttribute('aria-label', formatLangAria())
  langBtn.setAttribute('aria-haspopup', 'listbox')
  langBtn.setAttribute('aria-expanded', 'false')

  const flagCurrentWrap = document.createElement('span')
  flagCurrentWrap.className = 'lang-flag-current'
  const btnFlagImg = document.createElement('img')
  btnFlagImg.className = 'lang-btn-flag'
  btnFlagImg.src = getLocaleFlagUrl(i18n.currentLanguage)
  btnFlagImg.alt = ''
  flagCurrentWrap.appendChild(btnFlagImg)

  const codeSpan = document.createElement('span')
  codeSpan.className = 'lang-code'
  codeSpan.textContent = i18n.currentLanguage.toUpperCase()

  langBtn.appendChild(flagCurrentWrap)
  langBtn.appendChild(document.createTextNode(' '))
  langBtn.appendChild(codeSpan)

  const langDropdown = document.createElement('div')
  langDropdown.className = 'lang-dropdown-menu'
  langDropdown.setAttribute('role', 'listbox')
  langDropdown.style.display = 'none'

  const close = (): void => {
    langDropdown.style.display = 'none'
    langBtn.classList.remove('active')
    langBtn.setAttribute('aria-expanded', 'false')
    langContainer.classList.remove('open')
    menuContainer.classList.remove('has-lang-open')
  }

  const open = (): void => {
    onOpen?.()
    langDropdown.style.display = 'block'
    langBtn.classList.add('active')
    langBtn.setAttribute('aria-expanded', 'true')
    langContainer.classList.add('open')
    menuContainer.classList.add('has-lang-open')
  }

  const renderDropdown = (): void => {
    langDropdown.innerHTML = ''
    AVAILABLE_LOCALES.forEach((loc) => {
      const isCurrent = loc.code === i18n.currentLanguage
      const item = document.createElement('div')
      item.className = `lang-dropdown-item ${isCurrent ? 'active' : ''}`
      item.dataset.lang = loc.code
      item.setAttribute('role', 'option')
      item.setAttribute('tabindex', '0')
      item.setAttribute('aria-selected', String(isCurrent))

      const flagWrap = document.createElement('span')
      flagWrap.className = 'lang-flag'

      const flagImg = document.createElement('img')
      flagImg.className = 'lang-flag-img'
      flagImg.src = getLocaleFlagUrl(loc)
      flagImg.alt = loc.label
      flagImg.loading = 'lazy'

      const flagFallback = document.createElement('span')
      flagFallback.className = 'lang-flag-fallback'
      flagFallback.style.display = 'none'
      flagFallback.textContent = loc.flag

      flagImg.addEventListener('error', () => {
        flagImg.style.display = 'none'
        flagFallback.style.display = 'inline'
      })

      flagWrap.appendChild(flagImg)
      flagWrap.appendChild(flagFallback)

      const labelSpan = document.createElement('span')
      labelSpan.className = 'lang-label'
      labelSpan.textContent = loc.nativeName

      item.appendChild(flagWrap)
      item.appendChild(labelSpan)

      const selectLang = (event: Event): void => {
        event.stopPropagation()
        i18n.setLanguage(loc.code)
        close()
      }
      item.addEventListener('click', selectLang)
      item.addEventListener('keydown', (event: KeyboardEvent) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          selectLang(event)
        } else if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          close()
          langBtn.focus()
        }
      })
      langDropdown.appendChild(item)
    })
  }

  renderDropdown()

  langBtn.addEventListener('click', (event: MouseEvent) => {
    event.stopPropagation()
    if (langDropdown.style.display === 'block') {
      close()
    } else {
      open()
    }
  })

  const onDocumentClick = (): void => {
    close()
  }
  document.addEventListener('click', onDocumentClick)

  langContainer.appendChild(langBtn)
  langContainer.appendChild(langDropdown)

  return {
    container: langContainer,
    close,
    updateTranslations: (): void => {
      btnFlagImg.src = getLocaleFlagUrl(i18n.currentLanguage)
      btnFlagImg.alt = ''
      codeSpan.textContent = i18n.currentLanguage.toUpperCase()
      const toggleTitle = i18n.t('ui.languageToggle')
      langBtn.title = toggleTitle
      langBtn.setAttribute('aria-label', formatLangAria())
      renderDropdown()
    },
    dispose: (): void => {
      if (typeof document !== 'undefined') {
        document.removeEventListener('click', onDocumentClick)
      }
    },
  }
}
