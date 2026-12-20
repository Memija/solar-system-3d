import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '../../../i18n'
import { assembleDatePickerPopup } from '../views/DatePickerControlsBuilder'
import type { DatePickerBuilderCallbacks } from '../views/DatePickerHeaderBuilder'
import {
  applyDatePickerDisplayLocalization,
  applyDatePickerLocalizedLabels,
} from './DatePickerLocalization'

describe('DatePickerLocalization', () => {
  beforeEach(() => {
    i18n.setLanguage('en')
  })

  afterEach(() => {
    i18n.setLanguage('en')
  })

  it('formats display aria-label with or without visible date, custom label, and key', () => {
    const display = document.createElement('div')

    applyDatePickerDisplayLocalization(display, {})
    expect(display.getAttribute('aria-label')).toBeTruthy()
    expect(display.getAttribute('aria-label')).not.toContain(':')

    display.textContent = '2026-06-15'
    applyDatePickerDisplayLocalization(display, { customAriaLabel: 'Custom Date' })
    expect(display.getAttribute('aria-label')).toBe('Custom Date: 2026-06-15')

    applyDatePickerDisplayLocalization(display, { ariaLabelKey: 'datepicker.selectSimDateAria' })
    expect(display.getAttribute('aria-label')).toContain('2026-06-15')
  })

  it('localizes all popup controls, scrub buttons, milestones, and triggers tooltip refresh', () => {
    const noopCallbacks: DatePickerBuilderCallbacks = {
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
    }

    const refs = assembleDatePickerPopup({
      displayElement: document.createElement('div'),
      popupElement: document.createElement('div'),
      daysHeader: document.createElement('div'),
      daysGridElement: document.createElement('div'),
      callbacks: noopCallbacks,
    })

    const onRefreshTooltip = vi.fn()
    i18n.setLanguage('de')
    applyDatePickerLocalizedLabels(refs, { onRefreshTooltip })

    expect(onRefreshTooltip).toHaveBeenCalledTimes(1)
    expect(refs.closeBtn.getAttribute('aria-label')).toBe('Kalender schließen')
    expect(refs.scrubBtnItems[0].btn.textContent).toBe('-100J')
    expect(refs.milestoneChipEls.length).toBeGreaterThan(0)
    expect(refs.milestoneChipEls[0].chip.title).toContain('(')
  })
})
