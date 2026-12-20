import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  focusCalendarDayCell,
  positionDatePickerPopup,
  renderCalendarDaysGrid,
} from './DatePickerCalendarGrid'

describe('DatePickerCalendarGrid', () => {
  const originalWidth = window.innerWidth
  const originalHeight = window.innerHeight

  afterEach(() => {
    Object.defineProperty(window, 'innerWidth', { value: originalWidth, configurable: true })
    Object.defineProperty(window, 'innerHeight', { value: originalHeight, configurable: true })
    vi.restoreAllMocks()
    document.body.innerHTML = ''
  })

  it('positions popup for mobile, desktop below, desktop flip-above, and non-reanchor clamp', () => {
    const display = document.createElement('div')
    const popup = document.createElement('div')
    document.body.append(display, popup)

    // Mobile clears inline coordinates
    Object.defineProperty(window, 'innerWidth', { value: 400, configurable: true })
    popup.style.left = '100px'
    popup.style.top = '100px'
    positionDatePickerPopup(display, popup, true)
    expect(popup.style.left).toBe('')
    expect(popup.style.top).toBe('')

    // Desktop flips above when insufficient space below
    Object.defineProperty(window, 'innerWidth', { value: 1280, configurable: true })
    Object.defineProperty(window, 'innerHeight', { value: 700, configurable: true })
    vi.spyOn(display, 'getBoundingClientRect').mockReturnValue({
      top: 600,
      bottom: 630,
      left: 500,
      right: 600,
      width: 100,
      height: 30,
      x: 500,
      y: 600,
      toJSON: () => ({}),
    })
    Object.defineProperty(popup, 'offsetWidth', { value: 360, configurable: true })
    Object.defineProperty(popup, 'offsetHeight', { value: 300, configurable: true })

    positionDatePickerPopup(display, popup, true)
    expect(parseFloat(popup.style.top)).toBe(292)

    // Non-reanchor keeps existing top if still fits, or clamps when overflowing bottom
    popup.style.top = '100px'
    positionDatePickerPopup(display, popup, false)
    expect(popup.style.top).toBe('100px')

    popup.style.top = '500px'
    positionDatePickerPopup(display, popup, false)
    expect(parseFloat(popup.style.top)).toBe(388)
  })

  it('renders trailing and active day cells, highlights today, focuses day cells, and handles keyboard events', () => {
    const grid = document.createElement('div')
    document.body.appendChild(grid)
    const onSelectDate = vi.fn()
    const onNavigateByDays = vi.fn()

    const now = new Date()
    renderCalendarDaysGrid(grid, now, now, { onSelectDate, onNavigateByDays })

    expect(grid.querySelector('.datepicker-day-cell.is-today')).not.toBeNull()
    expect(grid.querySelector('.datepicker-day-cell.active')?.getAttribute('aria-current')).toBe(
      'date',
    )

    focusCalendarDayCell(grid, 1)
    expect(document.activeElement).toBe(grid.querySelectorAll('.datepicker-day-cell')[0])

    // Space key on day cell selects date; Space key on trailing slot selects trailing date
    const firstCell = grid.querySelector<HTMLElement>('.datepicker-day-cell')!
    firstCell.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }))
    expect(onSelectDate).toHaveBeenCalledTimes(1)

    const trailing = grid.querySelector<HTMLElement>('.datepicker-day-slot.trailing')
    if (trailing) {
      trailing.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }))
      expect(onSelectDate).toHaveBeenCalledTimes(2)
    }
  })
})
