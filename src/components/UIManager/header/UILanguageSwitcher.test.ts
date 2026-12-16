import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '../../../i18n'
import { createLanguageSwitcher } from './UILanguageSwitcher'

describe('UILanguageSwitcher', () => {
  let menuContainer: HTMLElement

  beforeEach(() => {
    i18n.setLanguage('en')
    menuContainer = document.createElement('div')
    document.body.appendChild(menuContainer)
  })

  afterEach(() => {
    menuContainer.remove()
    i18n.setLanguage('en')
  })

  it('opens, selects languages via click and keyboard, closes on Escape/outside click, and cleans up on dispose', () => {
    const onOpen = vi.fn()
    const switcher = createLanguageSwitcher(menuContainer, onOpen)
    menuContainer.appendChild(switcher.container)

    const btn = switcher.container.querySelector<HTMLButtonElement>('#hudLanguageBtn')!
    const dropdown = switcher.container.querySelector<HTMLElement>('.lang-dropdown-menu')!

    expect(btn.getAttribute('aria-expanded')).toBe('false')
    expect(dropdown.style.display).toBe('none')

    // Click button opens dropdown
    btn.click()
    expect(onOpen).toHaveBeenCalledTimes(1)
    expect(dropdown.style.display).toBe('block')
    expect(btn.getAttribute('aria-expanded')).toBe('true')
    expect(menuContainer.classList.contains('has-lang-open')).toBe(true)

    // Clicking button again closes dropdown
    btn.click()
    expect(dropdown.style.display).toBe('none')
    expect(btn.getAttribute('aria-expanded')).toBe('false')

    // Open and press Escape on an option to close and restore focus to trigger button
    btn.click()
    const deOption = dropdown.querySelector<HTMLElement>('[data-lang="de"]')!
    deOption.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(dropdown.style.display).toBe('none')
    expect(document.activeElement).toBe(btn)

    // Open and select German via Enter key
    btn.click()
    deOption.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    expect(i18n.currentLanguage).toBe('de')
    expect(dropdown.style.display).toBe('none')

    // updateTranslations updates code badge and aria-label
    switcher.updateTranslations()
    expect(btn.querySelector('.lang-code')?.textContent).toBe('DE')
    expect(btn.getAttribute('aria-label')).toContain('DE —')

    // Select Bosnian via Space key
    btn.click()
    const bsOption = dropdown.querySelector<HTMLElement>('[data-lang="bs"]')!
    bsOption.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }))
    expect(i18n.currentLanguage).toBe('bs')

    // Flag image error swaps to emoji fallback
    const flagImg = dropdown.querySelector<HTMLImageElement>('.lang-flag-img')!
    const flagFallback = dropdown.querySelector<HTMLElement>('.lang-flag-fallback')!
    flagImg.dispatchEvent(new Event('error'))
    expect(flagImg.style.display).toBe('none')
    expect(flagFallback.style.display).toBe('inline')

    // Document outside click closes dropdown
    btn.click()
    expect(dropdown.style.display).toBe('block')
    document.body.click()
    expect(dropdown.style.display).toBe('none')

    // Dispose detaches document listener
    btn.click()
    switcher.dispose()
    document.body.click()
    expect(dropdown.style.display).toBe('block')
  })
})
