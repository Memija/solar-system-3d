import { afterEach, describe, expect, it, vi } from 'vitest'

import { NOT_FOUND_LOCALES } from '../../i18n/not-found-locales'
import { NotFoundLanguageMenu } from './NotFoundLanguageMenu'

function createMenuDom(): {
  container: HTMLElement
  button: HTMLButtonElement
  dropdown: HTMLElement
} {
  const container = document.createElement('div')
  container.className = 'nf-lang-switcher'
  container.innerHTML = `
    <button type="button" class="nf-lang-btn" data-nf-lang-btn aria-expanded="false">
      <span class="nf-lang-flag-current"></span>
      <span class="nf-lang-code">en</span>
    </button>
    <div class="nf-lang-menu" data-nf-lang-menu role="listbox" hidden></div>
  `
  document.body.appendChild(container)
  return {
    container,
    button: container.querySelector<HTMLButtonElement>('[data-nf-lang-btn]')!,
    dropdown: container.querySelector<HTMLElement>('[data-nf-lang-menu]')!,
  }
}

describe('NotFoundLanguageMenu', () => {
  afterEach(() => {
    document.body.innerHTML = ''
    vi.restoreAllMocks()
  })

  it('renders locale options, handles flag error fallbacks, and reuses unchanged flag images', () => {
    const { container, button, dropdown } = createMenuDom()
    const onSelect = vi.fn()
    const menu = new NotFoundLanguageMenu({
      container,
      button,
      dropdown,
      baseUrl: '/solar-system-3d/',
      initialLanguage: 'en',
      onSelect,
    })

    menu.update('en', 'Change Language')
    const items = dropdown.querySelectorAll<HTMLButtonElement>('.nf-lang-item')
    expect(items).toHaveLength(NOT_FOUND_LOCALES.length)
    expect(button.getAttribute('aria-label')).toBe('EN — Change Language')

    // Unchanged src reuses existing <img> element rather than recreating it
    const firstBtnFlag = button.querySelector<HTMLImageElement>('img.nf-lang-btn-flag')!
    expect(firstBtnFlag.getAttribute('src')).toBe('/solar-system-3d/flags/gb.png')
    menu.update('en', 'Change Language')
    expect(button.querySelector<HTMLImageElement>('img.nf-lang-btn-flag')).toBe(firstBtnFlag)

    // Option flag error falls back to Unicode emoji flag
    const firstOptionFlagImg = dropdown.querySelector<HTMLImageElement>('.nf-lang-flag-img')!
    firstOptionFlagImg.dispatchEvent(new Event('error'))
    expect(dropdown.querySelector('.nf-lang-flag')?.textContent).toBe(NOT_FOUND_LOCALES[0].flag)

    // Button flag error falls back to Unicode emoji flag
    firstBtnFlag.dispatchEvent(new Event('error'))
    expect(button.querySelector('.nf-lang-flag-current')?.textContent).toBe('🇬🇧')

    // Delegated click ignores non-option padding and triggers onSelect for valid options
    dropdown.click()
    expect(onSelect).not.toHaveBeenCalled()

    const deOption = dropdown.querySelector<HTMLButtonElement>('[data-lang="de"]')!
    deOption.click()
    expect(onSelect).toHaveBeenCalledWith('de')
    expect(document.activeElement).toBe(button)

    menu.dispose()
    menu.dispose()
  })

  it('supports full ARIA listbox keyboard navigation, Escape, outside click, and null elements', () => {
    const { container, button, dropdown } = createMenuDom()
    const menu = new NotFoundLanguageMenu({
      container,
      button,
      dropdown,
      baseUrl: '/',
      initialLanguage: 'de',
      onSelect: vi.fn(),
    })
    menu.update('de', 'Sprache ändern')

    // ArrowDown on trigger button opens menu and focuses active locale ('de')
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
    expect(dropdown.hidden).toBe(false)
    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect((document.activeElement as HTMLElement)?.dataset.lang).toBe('de')

    // ArrowDown / ArrowUp / Home / End navigate items with wrap-around
    const items = Array.from(dropdown.querySelectorAll<HTMLButtonElement>('.nf-lang-item'))
    const deIndex = items.findIndex((el) => el.dataset.lang === 'de')

    dropdown.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
    expect(document.activeElement).toBe(items[(deIndex + 1) % items.length])

    dropdown.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }))
    expect(document.activeElement).toBe(items[deIndex])

    dropdown.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }))
    expect(document.activeElement).toBe(items[items.length - 1])

    dropdown.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }))
    expect(document.activeElement).toBe(items[0])

    // Escape closes menu and restores focus to trigger button
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(dropdown.hidden).toBe(true)
    expect(document.activeElement).toBe(button)

    // ArrowUp on trigger button opens menu and focuses last option
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }))
    expect(dropdown.hidden).toBe(false)
    expect(document.activeElement).toBe(items[items.length - 1])

    // Click inside container keeps open; outside click closes
    container.click()
    expect(dropdown.hidden).toBe(false)
    document.body.click()
    expect(dropdown.hidden).toBe(true)

    // Empty dropdown guards focus and keydown safely
    dropdown.replaceChildren()
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
    dropdown.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
    expect(dropdown.hidden).toBe(false)

    // Dispose closes open menu and removes listeners
    menu.dispose()
    expect(dropdown.hidden).toBe(true)

    // Minimal DOM with null nodes does not throw
    const emptyMenu = new NotFoundLanguageMenu({
      container: null,
      button: null,
      dropdown: null,
      baseUrl: '/',
      initialLanguage: 'en',
      onSelect: vi.fn(),
    })
    expect(() => {
      emptyMenu.update('en', 'Change Language')
      emptyMenu.setOpen(true)
      emptyMenu.dispose()
    }).not.toThrow()
  })
})
