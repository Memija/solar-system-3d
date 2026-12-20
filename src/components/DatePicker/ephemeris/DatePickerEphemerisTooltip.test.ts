import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import * as settingOptions from '../../../data/setting-options-data'
import { DatePickerEphemerisTooltip } from './DatePickerEphemerisTooltip'

describe('DatePickerEphemerisTooltip', () => {
  let portal: HTMLDivElement
  let target: HTMLSpanElement

  beforeEach(() => {
    portal = document.createElement('div')
    target = document.createElement('span')
    document.body.append(portal, target)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    portal.remove()
    target.remove()
    document.querySelectorAll('.datepicker-ephemeris-tooltip').forEach((el) => el.remove())
  })

  it('shows, toggles, refreshes, positions above bottom edge, and disposes cleanly', () => {
    const tooltip = new DatePickerEphemerisTooltip(portal)
    vi.spyOn(target, 'getBoundingClientRect').mockReturnValue({
      top: window.innerHeight - 30,
      bottom: window.innerHeight - 10,
      left: 400,
      right: 480,
      width: 80,
      height: 20,
      x: 400,
      y: window.innerHeight - 30,
      toJSON: () => ({}),
    })

    // Refresh while hidden is a no-op
    tooltip.refreshIfVisible(target)
    expect(portal.querySelector('.datepicker-ephemeris-tooltip')).toBeNull()

    // Toggle shows tooltip and flips above target near bottom edge
    tooltip.toggle(target)
    const el = portal.querySelector<HTMLElement>('.datepicker-ephemeris-tooltip')!
    expect(el).not.toBeNull()
    expect(tooltip.isVisibleFor(target)).toBe(true)
    expect(parseFloat(el.style.top)).toBeLessThan(window.innerHeight - 30)

    // Refresh while visible updates content in place
    tooltip.refreshIfVisible(target)
    expect(el.classList.contains('visible')).toBe(true)

    // Toggle again hides tooltip
    tooltip.toggle(target)
    expect(tooltip.isVisibleFor(target)).toBe(false)

    // Dispose removes element and is idempotent
    tooltip.dispose()
    tooltip.dispose()
    expect(portal.querySelector('.datepicker-ephemeris-tooltip')).toBeNull()
  })

  it('escapes tooltip text safely and exits gracefully when ephemeris metadata is unavailable', () => {
    vi.spyOn(settingOptions, 'getSettingOptionInfo').mockReturnValueOnce(undefined)
    const tooltip = new DatePickerEphemerisTooltip(null)
    tooltip.show(target)
    expect(document.querySelector('.datepicker-ephemeris-tooltip')).toBeNull()

    vi.spyOn(settingOptions, 'getSettingOptionInfo').mockReturnValueOnce({
      id: 'ephemeris',
      icon: '<svg></svg>',
      title: 'Ephemeris <J2000>',
      category: 'System',
      summary: 'A & B',
    })
    tooltip.show(target)
    const el = document.querySelector<HTMLElement>('.datepicker-ephemeris-tooltip')!
    expect(el.querySelector('.ctrl-info-tooltip-title')?.textContent).toBe('Ephemeris <J2000>')
    expect(el.querySelector('.ctrl-info-tooltip-desc')?.textContent).toBe('A & B')
    tooltip.dispose()
  })
})
