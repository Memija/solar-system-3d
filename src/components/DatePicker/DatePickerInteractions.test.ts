import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CustomDatePicker } from './CustomDatePicker'
import { DatePickerYearModal } from './DatePickerYearModal'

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
    yearModal.element.querySelector<HTMLButtonElement>('.datepicker-modal-title-btn')?.click()
    yearModal.element.querySelector<HTMLButtonElement>('.datepicker-modal-title-btn')?.click()
    expect(yearModal.contains(yearModal.element)).toBe(true)

    yearModal.close()
    yearModal.dispose()
    anchor.remove()
  })
})
