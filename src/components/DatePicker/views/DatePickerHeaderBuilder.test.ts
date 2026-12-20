import { describe, expect, it, vi } from 'vitest'

import type { DatePickerBuilderCallbacks } from './DatePickerHeaderBuilder'
import { buildHeroBanner, buildHudBar, buildNavigationHeader } from './DatePickerHeaderBuilder'

function createCallbacks(
  overrides: Partial<DatePickerBuilderCallbacks> = {},
): DatePickerBuilderCallbacks {
  return {
    onShowEphemerisTooltip: vi.fn(),
    onHideEphemerisTooltip: vi.fn(),
    onClosePopup: vi.fn(),
    onReturnToActiveMonth: vi.fn(),
    onSnapToToday: vi.fn(),
    onStepViewMonth: vi.fn(),
    onSelectMonth: vi.fn(),
    onStepViewYear: vi.fn(),
    onOpenYearModal: vi.fn(),
    onCommitYear: vi.fn(),
    onGetCurrentViewYear: () => 2026,
    onScrubDate: vi.fn(),
    onSelectMilestone: vi.fn(),
    ...overrides,
  }
}

describe('DatePickerHeaderBuilder', () => {
  it('builds HUD bar, hero banner, and navigation header with accessible decorative icons and callbacks', () => {
    const callbacks = createCallbacks()
    const hud = buildHudBar(callbacks)
    const hero = buildHeroBanner(callbacks)
    const nav = buildNavigationHeader(callbacks)

    expect(hud.element.querySelector('.datepicker-pulse-beacon')?.getAttribute('aria-hidden')).toBe(
      'true',
    )
    expect(hero.element.querySelector('.live-dot')?.getAttribute('aria-hidden')).toBe('true')
    expect(nav.element.querySelector('.select-chevron')?.getAttribute('aria-hidden')).toBe('true')

    // Click without onToggleEphemerisTooltip falls back to onShowEphemerisTooltip
    hud.hudEpochTagEl.click()
    expect(callbacks.onShowEphemerisTooltip).toHaveBeenCalledWith(hud.hudEpochTagEl)
    hud.hudEpochTagEl.dispatchEvent(new FocusEvent('focus'))
    hud.hudEpochTagEl.dispatchEvent(new FocusEvent('blur'))
    expect(callbacks.onHideEphemerisTooltip).toHaveBeenCalledTimes(1)

    hud.closeBtn.click()
    expect(callbacks.onClosePopup).toHaveBeenCalledTimes(1)

    hero.heroReturnBtn.click()
    expect(callbacks.onReturnToActiveMonth).toHaveBeenCalledTimes(1)

    hero.livePill.click()
    expect(callbacks.onSnapToToday).toHaveBeenCalledTimes(1)

    // Month select change triggers onSelectMonth
    const opt = document.createElement('option')
    opt.value = '7'
    nav.monthSelect.appendChild(opt)
    nav.monthSelect.value = '7'
    nav.monthSelect.dispatchEvent(new Event('change'))
    expect(callbacks.onSelectMonth).toHaveBeenCalledWith(7)

    // Invalid year input resets back to current view year
    nav.yearInput.value = 'invalid'
    nav.yearInput.dispatchEvent(new Event('change'))
    expect(nav.yearInput.value).toBe('2026')
    expect(callbacks.onCommitYear).not.toHaveBeenCalled()
  })
})
