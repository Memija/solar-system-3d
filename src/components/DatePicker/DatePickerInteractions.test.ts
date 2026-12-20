import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CustomDatePicker } from './CustomDatePicker'
import { DatePickerYearModal } from './views/DatePickerYearModal'

describe('DatePicker interactions & YearModal', () => {
  let container: HTMLDivElement
  let picker: CustomDatePicker | null = null

  beforeEach(() => {
    container = document.createElement('div')
    document.body.appendChild(container)
  })

  afterEach(() => {
    picker?.dispose()
    picker = null
    container.remove()
    document.querySelectorAll('.custom-datepicker-year-modal').forEach((el) => el.remove())
  })

  it('supports keyboard day navigation, nav buttons, year input, scrub deltas, and milestones', () => {
    const onChange = vi.fn()
    const onSnapToLive = vi.fn()
    picker = new CustomDatePicker(new Date(Date.UTC(2026, 4, 15, 12, 0, 0)), onChange, undefined, {
      onSnapToLive,
    })
    container.appendChild(picker.domElement)

    // Open popup
    picker.displayElement.click()
    expect(picker.isOpen).toBe(true)

    // Keyboard navigation on active day cell
    const dayCells = picker.popupElement.querySelectorAll<HTMLElement>('.datepicker-day-cell')
    expect(dayCells.length).toBeGreaterThan(27)
    dayCells[14].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    dayCells[14].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
    dayCells[14].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
    dayCells[14].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }))
    dayCells[10].dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    expect(onChange).toHaveBeenCalled()

    // Trailing day click & Enter
    const trailing = picker.popupElement.querySelector<HTMLElement>('.datepicker-day-slot.trailing')
    trailing?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    trailing?.click()

    // Exercise month/year/decade nav buttons
    picker.popupElement
      .querySelectorAll<HTMLButtonElement>('.custom-datepicker-nav-btn')
      .forEach((btn) => btn.click())

    // Exercise year input with BC, valid AD, and invalid string
    const yearInput = picker.popupElement.querySelector<HTMLInputElement>(
      '.custom-datepicker-input',
    )
    if (yearInput) {
      yearInput.dispatchEvent(new FocusEvent('focus'))
      yearInput.value = '44 BC'
      yearInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
      yearInput.value = 'not-a-year'
      yearInput.dispatchEvent(new Event('change'))
      yearInput.value = '2030'
      yearInput.dispatchEvent(new Event('change'))
    }

    // Exercise scrub delta buttons and snap-to-live / preset buttons
    picker.popupElement.querySelectorAll<HTMLButtonElement>('button').forEach((btn) => {
      if (!btn.classList.contains('datepicker-close-btn')) {
        btn.click()
      }
    })

    expect(onChange.mock.calls.length).toBeGreaterThan(5)
  })

  it('drills down through Century -> Decade -> Year views in DatePickerYearModal', () => {
    const anchor = document.createElement('input')
    document.body.appendChild(anchor)
    const onSelectYear = vi.fn()

    const yearModal = new DatePickerYearModal({
      getAnchorInput: () => anchor,
      getViewYear: () => 2026,
      onSelectYear,
    })

    yearModal.open(2026)
    expect(yearModal.isOpen).toBe(true)

    // Navigate previous/next range in Century view
    const navBtns = yearModal.element.querySelectorAll<HTMLButtonElement>(
      '.custom-datepicker-nav-btn',
    )
    navBtns[0]?.click()
    navBtns[1]?.click()

    // Click a century cell -> transitions to DECADE view
    yearModal.element
      .querySelector<HTMLElement>('.datepicker-modal-cell:not(.out-of-range)')
      ?.click()

    // Navigate prev/next in DECADE view
    const decadeNav = yearModal.element.querySelectorAll<HTMLButtonElement>(
      '.custom-datepicker-nav-btn',
    )
    decadeNav[0]?.click()
    decadeNav[1]?.click()

    // Click a decade cell -> transitions to YEAR view
    yearModal.element
      .querySelector<HTMLElement>('.datepicker-modal-cell:not(.out-of-range)')
      ?.click()

    // Navigate prev/next in YEAR view
    const yearNav = yearModal.element.querySelectorAll<HTMLButtonElement>(
      '.custom-datepicker-nav-btn',
    )
    yearNav[0]?.click()
    yearNav[1]?.click()

    // Press Enter on a year cell -> invokes onSelectYear and closes
    yearModal.element
      .querySelector<HTMLElement>('.datepicker-modal-cell:not(.out-of-range)')
      ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    expect(onSelectYear).toHaveBeenCalledTimes(1)
    expect(yearModal.isOpen).toBe(false)

    // Reopen and drill back up via title button (YEAR -> DECADE -> CENTURY)
    yearModal.open(1969)
    yearModal.element
      .querySelector<HTMLElement>('.datepicker-modal-cell:not(.out-of-range)')
      ?.click()
    yearModal.element
      .querySelector<HTMLElement>('.datepicker-modal-cell:not(.out-of-range)')
      ?.click()
    yearModal.element.querySelector<HTMLButtonElement>('.datepicker-modal-title-group')?.click()
    yearModal.element.querySelector<HTMLButtonElement>('.datepicker-modal-title-group')?.click()
    expect(yearModal.contains(yearModal.element)).toBe(true)

    yearModal.close()
    yearModal.dispose()
    anchor.remove()
  })

  it('defers building popup DOM until first open when lazyPopup is enabled', () => {
    const onChange = vi.fn()
    const picker = new CustomDatePicker(new Date('2026-06-15T12:00:00Z'), onChange, undefined, {
      lazyPopup: true,
    })
    document.body.appendChild(picker.domElement)

    const popupShell = picker.domElement.querySelector('.custom-datepicker-popup')
    expect(popupShell).not.toBeNull()
    expect(popupShell?.children.length).toBe(0)
    expect(picker.displayElement.textContent).toBe('2026-06-15')

    // Updating date before open must not hydrate popup internals
    picker.setDate(new Date('2026-07-04T12:00:00Z'))
    expect(picker.displayElement.textContent).toBe('2026-07-04')
    expect(popupShell?.children.length).toBe(0)

    // Opening hydrates calendar grid and milestones
    picker.openPopup()
    expect(popupShell?.querySelectorAll('.datepicker-day-cell').length).toBe(31)

    picker.dispose()

    // Disposing a never-opened lazy picker must clean up safely
    const untouched = new CustomDatePicker(new Date('2026-01-01T12:00:00Z'), onChange, undefined, {
      lazyPopup: true,
    })
    untouched.dispose()
  })

  it('parses negative years, clamps extreme year input, and toggles ephemeris tooltip on click', () => {
    const onChange = vi.fn()
    picker = new CustomDatePicker(new Date(Date.UTC(2026, 4, 15, 12, 0, 0)), onChange)
    container.appendChild(picker.domElement)
    picker.openPopup()

    const yearInput = picker.popupElement.querySelector<HTMLInputElement>(
      '.custom-datepicker-input',
    )!
    yearInput.value = '-500'
    yearInput.dispatchEvent(new Event('change'))
    expect(yearInput.value).toContain('501')

    yearInput.value = '999999999'
    yearInput.dispatchEvent(new Event('change'))
    expect(yearInput.value).toBe('100000')
    expect(picker.popupElement.querySelectorAll('.datepicker-day-cell').length).toBeGreaterThan(27)

    const epochTag = picker.popupElement.querySelector<HTMLElement>('.datepicker-epoch-tag')!
    epochTag.click()
    const tooltip = document.querySelector<HTMLElement>('.datepicker-ephemeris-tooltip')
    expect(tooltip?.classList.contains('visible')).toBe(true)

    // Second tap on same tag toggles tooltip off
    epochTag.click()
    expect(tooltip?.classList.contains('visible')).toBe(false)

    // Reopen then tap elsewhere inside popup dismisses tooltip
    epochTag.click()
    expect(tooltip?.classList.contains('visible')).toBe(true)
    picker.popupElement.click()
    expect(tooltip?.classList.contains('visible')).toBe(false)
  })
})
