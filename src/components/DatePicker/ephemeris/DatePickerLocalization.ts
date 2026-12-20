import { getLocalizedEventImpact, getLocalizedEventName } from '../../../data/historical-events'
import { getSettingOptionInfo } from '../../../data/setting-options-data'
import type { HistoricalSpaceEvent } from '../../../types'
import { getShortChipLabel, tr } from './DatePickerEphemeris'

export interface ScrubBtnItem {
  btn: HTMLButtonElement
  sign: '-' | '+'
  amount: number
  unitKey: 'day' | 'year'
  tooltipKey: string
  fallbackTooltip: string
}

export interface MilestoneChipItem {
  evt: HistoricalSpaceEvent
  chip: HTMLButtonElement
  labelEl: HTMLElement
}

export interface DatePickerPopupRefs {
  displayElement: HTMLElement
  popupElement: HTMLElement
  monthSelect: HTMLSelectElement
  yearInput: HTMLInputElement
  ephemerisBannerDate: HTMLElement
  ephemerisBannerJd: HTMLElement
  heroReturnBtn: HTMLButtonElement
  hudStatusTitleEl: HTMLElement
  hudEpochTagEl: HTMLElement
  closeBtn: HTMLButtonElement
  livePill: HTMLButtonElement
  livePillLabelEl: HTMLElement
  decMonthBtn: HTMLButtonElement
  incMonthBtn: HTMLButtonElement
  decDecadeBtn: HTMLButtonElement
  decYearBtn: HTMLButtonElement
  incYearBtn: HTMLButtonElement
  incDecadeBtn: HTMLButtonElement
  scrubBtnItems: ScrubBtnItem[]
  milestoneHeaderTitleEl: HTMLElement
  milestoneChipEls: MilestoneChipItem[]
}

export function applyDatePickerDisplayLocalization(
  displayElement: HTMLElement,
  options: {
    ariaLabelKey?: string
    customAriaLabel?: string
  },
): void {
  displayElement.title = tr(
    'datepicker.openCalendarTooltip',
    'Click to open Flight Chronometer & Ephemeris Calendar',
  )
  const displayAria = options.ariaLabelKey
    ? tr(options.ariaLabelKey, options.customAriaLabel || 'Flight Chronometer Date')
    : options.customAriaLabel || tr('datepicker.chronometerDateAria', 'Flight Chronometer Date')
  const visibleDate = displayElement.textContent?.trim()
  displayElement.setAttribute(
    'aria-label',
    visibleDate ? `${displayAria}: ${visibleDate}` : displayAria,
  )
}

export function applyDatePickerLocalizedLabels(
  refs: DatePickerPopupRefs,
  options: {
    ariaLabelKey?: string
    customAriaLabel?: string
    onRefreshTooltip: () => void
  },
): void {
  applyDatePickerDisplayLocalization(refs.displayElement, options)

  refs.popupElement.setAttribute(
    'aria-label',
    tr('datepicker.calendarDialogAria', 'Flight Chronometer Calendar'),
  )
  refs.hudStatusTitleEl.textContent = tr(
    'datepicker.chronometerTitle',
    'Astronavigation Chronometer',
  )

  refs.hudEpochTagEl.textContent = tr('ui.ephemerisTag', 'Ephemeris')
  const info = getSettingOptionInfo('ephemeris')
  const infoWord = tr('ui.help', 'Information')
  const titleText = info?.title || tr('ui.ephemerisTag', 'Ephemeris')
  refs.hudEpochTagEl.setAttribute('aria-label', `${infoWord}: ${titleText}`)
  options.onRefreshTooltip()

  refs.closeBtn.setAttribute('aria-label', tr('datepicker.closeCalendarAria', 'Close Calendar'))
  refs.closeBtn.title = tr('ui.close', 'Close')

  refs.heroReturnBtn.setAttribute(
    'aria-label',
    tr('datepicker.returnToActiveMonthAria', 'Return to Active Simulation Month'),
  )
  refs.heroReturnBtn.title = tr(
    'datepicker.returnToActiveDateTitle',
    'Return calendar view to active simulation date',
  )

  refs.livePill.title = tr('datepicker.snapToToday', 'Snap to Real-Time Today')
  refs.livePillLabelEl.textContent = tr('datepicker.todayShort', 'Today')

  const uDay = tr('datepicker.stepUnits.day', 'd')
  const uMonth = tr('datepicker.stepUnits.month', 'm')
  const uYear = tr('datepicker.stepUnits.year', 'y')

  const prevMonth = tr('datepicker.prevMonth', 'Previous Month')
  refs.decMonthBtn.setAttribute('aria-label', prevMonth)
  refs.decMonthBtn.title = `${prevMonth} (-1${uMonth})`

  refs.monthSelect.setAttribute('aria-label', tr('datepicker.selectMonth', 'Select Month'))

  const nextMonth = tr('datepicker.nextMonth', 'Next Month')
  refs.incMonthBtn.setAttribute('aria-label', nextMonth)
  refs.incMonthBtn.title = `${nextMonth} (+1${uMonth})`

  const prevDecade = tr('datepicker.prevDecade', 'Previous Decade')
  const prev10 = tr('datepicker.prev10Years', 'Previous 10 Years')
  refs.decDecadeBtn.setAttribute('aria-label', prevDecade)
  refs.decDecadeBtn.title = `${prev10} (-10${uYear})`

  const prevYear = tr('datepicker.prevYear', 'Previous Year')
  refs.decYearBtn.setAttribute('aria-label', prevYear)
  refs.decYearBtn.title = `${prevYear} (-1${uYear})`

  refs.yearInput.setAttribute('aria-label', tr('datepicker.observationYear', 'Observation Year'))
  refs.yearInput.title = tr(
    'datepicker.yearInputTooltip',
    'Click to browse centuries, or type year & press Enter',
  )

  const nextYear = tr('datepicker.nextYear', 'Next Year')
  refs.incYearBtn.setAttribute('aria-label', nextYear)
  refs.incYearBtn.title = `${nextYear} (+1${uYear})`

  const nextDecade = tr('datepicker.nextDecade', 'Next Decade')
  const next10 = tr('datepicker.next10Years', 'Next 10 Years')
  refs.incDecadeBtn.setAttribute('aria-label', nextDecade)
  refs.incDecadeBtn.title = `${next10} (+10${uYear})`

  refs.scrubBtnItems.forEach(({ btn, sign, amount, unitKey, tooltipKey, fallbackTooltip }) => {
    const unit = unitKey === 'day' ? uDay : uYear
    btn.textContent = `${sign}${amount}${unit}`
    btn.title = tr(tooltipKey, fallbackTooltip)
  })

  refs.milestoneHeaderTitleEl.textContent = tr(
    'datepicker.spaceMilestones',
    'Space Flight Milestones',
  )
  refs.milestoneChipEls.forEach(({ evt, chip, labelEl }) => {
    const locName = getLocalizedEventName(evt)
    const locImpact = getLocalizedEventImpact(evt)
    chip.title = `${locName} (${evt.date.getUTCFullYear()}): ${locImpact}`
    labelEl.textContent = getShortChipLabel(evt)
  })
}
