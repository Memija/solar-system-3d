import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { i18n } from '../../../i18n'
import { buildShortcutsContentHtml } from './ShortcutsModalContent'

describe('ShortcutsModalContent', () => {
  beforeEach(() => {
    i18n.setLanguage('en')
  })

  afterEach(() => {
    i18n.setLanguage('en')
  })

  it('renders all 6 shortcut categories with kbd badges and localized labels', () => {
    const wrapper = document.createElement('div')
    wrapper.innerHTML = buildShortcutsContentHtml()

    const sections = wrapper.querySelectorAll('.shortcuts-section')
    expect(sections).toHaveLength(6)

    const kbds = Array.from(wrapper.querySelectorAll('kbd')).map((el) => el.textContent)
    expect(kbds).toContain('1')
    expect(kbds).toContain('8')
    expect(kbds).toContain('Space')
    expect(kbds).toContain('B')
    expect(kbds).toContain('L')
    expect(kbds).toContain('O')
    expect(kbds).toContain('Esc')
    expect(wrapper.innerHTML).toContain('<kbd>1</kbd>–<kbd>8</kbd>')
    expect(wrapper.innerHTML).toContain('<kbd>?</kbd> / <kbd>H</kbd>')

    // Updates labels cleanly when locale changes
    i18n.setLanguage('de')
    wrapper.innerHTML = buildShortcutsContentHtml()
    expect(wrapper.textContent).toContain(i18n.t('shortcuts.resetView'))
    expect(wrapper.textContent).toContain(i18n.t('shortcuts.orbits'))
    expect(wrapper.textContent).toContain(i18n.t('controls.showMoons'))
  })
})
