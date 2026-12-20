import { describe, expect, it } from 'vitest'

import { NOT_FOUND_TRANSLATIONS } from '../../i18n/not-found-locales'
import { createNotFoundMarkup } from './NotFoundTemplate'

describe('NotFoundTemplate', () => {
  it('creates the full 404 shell with ARIA parity and Solar System branding', () => {
    const root = createNotFoundMarkup()

    expect(root.id).toBe('not-found-page')
    expect(root.className).toBe('not-found-page')
    expect(root.querySelector('canvas.nf-starfield')?.getAttribute('aria-hidden')).toBe('true')

    // Language switcher ARIA wiring matches 404.html
    const langBtn = root.querySelector<HTMLButtonElement>('[data-nf-lang-btn]')
    const langMenu = root.querySelector<HTMLElement>('[data-nf-lang-menu]')
    expect(langBtn?.id).toBe('nf-lang-btn')
    expect(langBtn?.getAttribute('aria-haspopup')).toBe('listbox')
    expect(langBtn?.getAttribute('aria-expanded')).toBe('false')
    expect(langBtn?.getAttribute('aria-controls')).toBe('nf-lang-menu')
    expect(langMenu?.id).toBe('nf-lang-menu')
    expect(langMenu?.getAttribute('role')).toBe('listbox')
    expect(langMenu?.getAttribute('aria-labelledby')).toBe('nf-lang-btn')
    expect(langMenu?.hidden).toBe(true)

    // Landmarks, status badge, orrery, and navigation controls
    expect(root.querySelector('.nf-status-badge')?.getAttribute('role')).toBe('status')
    expect(root.querySelector('.nf-orrery')?.getAttribute('role')).toBe('img')
    expect(root.querySelector('.nf-orrery')?.getAttribute('aria-label')).toBe(
      NOT_FOUND_TRANSLATIONS.en.orreryAriaLabel,
    )
    expect(root.querySelector('nav.nf-actions')?.getAttribute('aria-label')).toBe(
      NOT_FOUND_TRANSLATIONS.en.recoveryNavAriaLabel,
    )
    expect(root.querySelector('h1#nf-heading')?.textContent).toBe(NOT_FOUND_TRANSLATIONS.en.heading)

    // Branding rule: Solar System (never Solar System 3D)
    expect(root.textContent).toContain('Solar System')
    expect(root.textContent).not.toContain('Solar System 3D')
  })
})
