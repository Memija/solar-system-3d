import { describe, expect, it, vi } from 'vitest'

import {
  assembleDatePickerPopup,
  buildMilestonesSection,
  buildScrubBar,
} from './DatePickerControlsBuilder'
import type { DatePickerBuilderCallbacks } from './DatePickerHeaderBuilder'

describe('DatePickerControlsBuilder', () => {
  it('builds scrub bar steps, historical milestones, and assembles popup with tooltip dismissal', () => {
    const callbacks: DatePickerBuilderCallbacks = {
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
      onScrubDate: vi.fn((modifier) => modifier(new Date(Date.UTC(2026, 0, 15)))),
      onSelectMilestone: vi.fn(),
    }

    const scrub = buildScrubBar(callbacks)
    expect(scrub.scrubBtnItems).toHaveLength(8)
    expect(scrub.element.querySelector('.scrub-divider')?.getAttribute('aria-hidden')).toBe('true')
    scrub.scrubBtnItems.forEach(({ btn }) => btn.click())
    expect(callbacks.onScrubDate).toHaveBeenCalledTimes(8)

    const milestones = buildMilestonesSection(callbacks)
    expect(milestones.milestoneChipEls.length).toBeGreaterThan(0)
    expect(
      milestones.element.querySelector('.milestone-title-icon')?.getAttribute('aria-hidden'),
    ).toBe('true')
    milestones.milestoneChipEls[0].chip.click()
    expect(callbacks.onSelectMilestone).toHaveBeenCalledTimes(1)

    const popup = document.createElement('div')
    const refs = assembleDatePickerPopup({
      displayElement: document.createElement('div'),
      popupElement: popup,
      daysHeader: document.createElement('div'),
      daysGridElement: document.createElement('div'),
      callbacks,
    })
    expect(refs.popupElement).toBe(popup)
    popup.dispatchEvent(new Event('scroll'))
    expect(callbacks.onHideEphemerisTooltip).toHaveBeenCalledTimes(1)
  })
})
