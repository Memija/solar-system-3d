import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { MAX_EPHEMERIS_YEAR } from '../ephemeris/DatePickerEphemeris'
import { DatePickerYearModal } from './DatePickerYearModal'

describe('DatePickerYearModal', () => {
  let anchor: HTMLInputElement

  beforeEach(() => {
    anchor = document.createElement('input')
    document.body.appendChild(anchor)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    anchor.remove()
    document.querySelectorAll('.custom-datepicker-year-modal').forEach((el) => el.remove())
  })

  it('drills Century -> Decade -> Year, zooms back out via title button, clamps range, and positions above bottom edge', () => {
    const onSelectYear = vi.fn()
    const modal = new DatePickerYearModal({
      getAnchorInput: () => anchor,
      getViewYear: () => 2026,
      onSelectYear,
    })

    // Position flips above anchor when near bottom of viewport
    Object.defineProperty(window, 'innerHeight', { value: 600, configurable: true })
    vi.spyOn(anchor, 'getBoundingClientRect').mockReturnValue({
      top: 520,
      bottom: 550,
      left: 300,
      right: 380,
      width: 80,
      height: 30,
      x: 300,
      y: 520,
      toJSON: () => ({}),
    })

    modal.open(2026)
    expect(parseFloat(modal.element.style.top)).toBeLessThan(520)

    // Century -> Decade -> Year
    modal.element.querySelector<HTMLElement>('.datepicker-modal-cell:not(.out-of-range)')!.click()
    expect(modal.element.querySelector('.datepicker-modal-level')?.textContent).toBe('Decade')

    modal.element.querySelector<HTMLElement>('.datepicker-modal-cell:not(.out-of-range)')!.click()
    expect(modal.element.querySelector('.datepicker-modal-level')?.textContent).toBe('Year')

    // Zoom out Year -> Decade -> Century via .datepicker-modal-title-group
    modal.element.querySelector<HTMLButtonElement>('.datepicker-modal-title-group')!.click()
    expect(modal.element.querySelector('.datepicker-modal-level')?.textContent).toBe('Decade')

    modal.element.querySelector<HTMLButtonElement>('.datepicker-modal-title-group')!.click()
    expect(modal.element.querySelector('.datepicker-modal-level')?.textContent).toBe('Century')

    // Close button closes modal
    modal.element.querySelector<HTMLButtonElement>('.datepicker-modal-close')!.click()
    expect(modal.isOpen).toBe(false)

    // Extreme baseYear clamps cleanly at MAX_EPHEMERIS_YEAR
    modal.open(MAX_EPHEMERIS_YEAR + 5000)
    const nextBtn = modal.element.querySelectorAll<HTMLButtonElement>(
      '.custom-datepicker-nav-btn',
    )[1]
    nextBtn.click()
    expect(modal.element.querySelector('.datepicker-modal-title')?.textContent).toContain('100000')

    // Space key on a year cell commits selection
    modal.element.querySelector<HTMLElement>('.datepicker-modal-cell:not(.out-of-range)')!.click()
    modal.element.querySelector<HTMLElement>('.datepicker-modal-cell:not(.out-of-range)')!.click()
    modal.element
      .querySelector<HTMLElement>('.datepicker-modal-cell:not(.out-of-range)')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }))
    expect(onSelectYear).toHaveBeenCalledTimes(1)

    // Dispose is idempotent and prevents post-dispose open()
    modal.dispose()
    modal.dispose()
    modal.open(2026)
    expect(modal.isOpen).toBe(false)
  })
})
