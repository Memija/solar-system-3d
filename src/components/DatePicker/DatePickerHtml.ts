import { HISTORICAL_SPACE_EVENTS } from '../../data/historical-events'
import { i18n } from '../../i18n'
import type { HistoricalSpaceEvent } from '../../types'
import { svgIcon } from '../../utils/ui/svg-icons'
import { clampEphemerisYear, formatYear } from './DatePickerEphemeris'
import type { MilestoneChipItem, ScrubBtnItem } from './DatePickerLocalization'

export interface DatePickerBuilderCallbacks {
  onShowEphemerisTooltip: (targetEl: HTMLElement) => void
  onToggleEphemerisTooltip?: (targetEl: HTMLElement) => void
  onHideEphemerisTooltip: () => void
  onClosePopup: () => void
  onReturnToActiveMonth: () => void
  onSnapToToday: () => void
  onStepViewMonth: (deltaMonths: number) => void
  onSelectMonth: (monthIndex: number) => void
  onStepViewYear: (deltaYears: number) => void
  onOpenYearModal: () => void
  onCommitYear: (year: number) => void
  onGetCurrentViewYear: () => number
  onScrubDate: (modifier: (d: Date) => void) => void
  onSelectMilestone: (evt: HistoricalSpaceEvent) => void
}

function attachEphemerisTooltipHandlers(
  el: HTMLElement,
  callbacks: DatePickerBuilderCallbacks,
): void {
  el.dataset.optionId = 'ephemeris'
  el.tabIndex = 0
  el.addEventListener('mouseenter', () => callbacks.onShowEphemerisTooltip(el))
  el.addEventListener('mouseleave', () => callbacks.onHideEphemerisTooltip())
  el.addEventListener('focus', () => callbacks.onShowEphemerisTooltip(el))
  el.addEventListener('blur', () => callbacks.onHideEphemerisTooltip())
  el.addEventListener('click', (e) => {
    e.preventDefault()
    e.stopPropagation()
    if (callbacks.onToggleEphemerisTooltip) {
      callbacks.onToggleEphemerisTooltip(el)
    } else {
      callbacks.onShowEphemerisTooltip(el)
    }
  })
}

export function buildHudBar(callbacks: DatePickerBuilderCallbacks): {
  element: HTMLElement
  hudStatusTitleEl: HTMLElement
  hudEpochTagEl: HTMLElement
  closeBtn: HTMLButtonElement
} {
  const hudBar = document.createElement('div')
  hudBar.className = 'datepicker-hud-bar'

  const hudStatus = document.createElement('div')
  hudStatus.className = 'datepicker-status-badge'
  const beacon = document.createElement('span')
  beacon.className = 'datepicker-pulse-beacon'
  const hudStatusTitleEl = document.createElement('span')
  hudStatusTitleEl.className = 'hud-status-title'
  hudStatus.appendChild(beacon)
  hudStatus.appendChild(hudStatusTitleEl)
  hudBar.appendChild(hudStatus)

  const hudRight = document.createElement('div')
  hudRight.className = 'datepicker-hud-right'

  const epochWrap = document.createElement('div')
  epochWrap.className = 'datepicker-epoch-wrap'

  const hudEpochTagEl = document.createElement('span')
  hudEpochTagEl.className = 'datepicker-epoch-tag'
  attachEphemerisTooltipHandlers(hudEpochTagEl, callbacks)
  epochWrap.appendChild(hudEpochTagEl)
  hudRight.appendChild(epochWrap)

  const closeBtn = document.createElement('button')
  closeBtn.type = 'button'
  closeBtn.className = 'datepicker-close-x-btn'
  closeBtn.setAttribute('aria-label', 'Close Calendar')
  closeBtn.innerHTML = svgIcon('close')
  closeBtn.onclick = (e) => {
    e.stopPropagation()
    callbacks.onClosePopup()
  }
  hudRight.appendChild(closeBtn)
  hudBar.appendChild(hudRight)

  return { element: hudBar, hudStatusTitleEl, hudEpochTagEl, closeBtn }
}

export function buildHeroBanner(callbacks: DatePickerBuilderCallbacks): {
  element: HTMLElement
  ephemerisBannerDate: HTMLElement
  ephemerisBannerJd: HTMLElement
  heroReturnBtn: HTMLButtonElement
  livePill: HTMLButtonElement
  livePillLabelEl: HTMLElement
} {
  const heroBanner = document.createElement('div')
  heroBanner.className = 'datepicker-hero-banner'

  const heroLeft = document.createElement('div')
  heroLeft.className = 'hero-left-wrap'

  const ephemerisBannerDate = document.createElement('div')
  ephemerisBannerDate.className = 'hero-date-readout'

  const jdRow = document.createElement('div')
  jdRow.className = 'hero-jd-row'

  const ephemerisBannerJd = document.createElement('div')
  ephemerisBannerJd.className = 'hero-jd-readout'
  attachEphemerisTooltipHandlers(ephemerisBannerJd, callbacks)
  jdRow.appendChild(ephemerisBannerJd)

  heroLeft.appendChild(ephemerisBannerDate)
  heroLeft.appendChild(jdRow)
  heroBanner.appendChild(heroLeft)

  const heroActions = document.createElement('div')
  heroActions.className = 'hero-actions-wrap'

  const heroReturnBtn = document.createElement('button')
  heroReturnBtn.type = 'button'
  heroReturnBtn.className = 'hero-return-btn'
  heroReturnBtn.setAttribute('aria-label', 'Return to Active Simulation Month')
  heroReturnBtn.title = 'Return calendar view to active simulation date'
  heroReturnBtn.innerHTML = svgIcon('reset')
  heroReturnBtn.style.display = 'none'
  heroReturnBtn.onclick = (e) => {
    e.stopPropagation()
    callbacks.onReturnToActiveMonth()
  }
  heroActions.appendChild(heroReturnBtn)

  const livePill = document.createElement('button')
  livePill.type = 'button'
  livePill.className = 'hero-live-pill'
  const liveDot = document.createElement('span')
  liveDot.className = 'live-dot'
  const livePillLabelEl = document.createElement('span')
  livePill.appendChild(liveDot)
  livePill.appendChild(livePillLabelEl)
  livePill.title = 'Snap to Real-Time Today'
  livePill.onclick = (e) => {
    e.stopPropagation()
    callbacks.onSnapToToday()
  }
  heroActions.appendChild(livePill)
  heroBanner.appendChild(heroActions)

  return {
    element: heroBanner,
    ephemerisBannerDate,
    ephemerisBannerJd,
    heroReturnBtn,
    livePill,
    livePillLabelEl,
  }
}

function createNavButton(
  iconName: 'chevron-left' | 'chevron-right' | 'chevrons-left' | 'chevrons-right',
  extraClass: string,
  ariaLabel: string,
  title: string,
  onClick: () => void,
): HTMLButtonElement {
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.innerHTML = svgIcon(iconName)
  btn.className = `custom-datepicker-nav-btn ${extraClass}`
  btn.setAttribute('aria-label', ariaLabel)
  btn.title = title
  btn.onclick = (e) => {
    e.stopPropagation()
    onClick()
  }
  return btn
}

export function buildNavigationHeader(callbacks: DatePickerBuilderCallbacks): {
  element: HTMLElement
  monthSelect: HTMLSelectElement
  yearInput: HTMLInputElement
  decMonthBtn: HTMLButtonElement
  incMonthBtn: HTMLButtonElement
  decDecadeBtn: HTMLButtonElement
  decYearBtn: HTMLButtonElement
  incYearBtn: HTMLButtonElement
  incDecadeBtn: HTMLButtonElement
} {
  const header = document.createElement('div')
  header.className = 'custom-datepicker-header'

  const monthContainer = document.createElement('div')
  monthContainer.className = 'custom-datepicker-month-container'

  const decMonthBtn = createNavButton(
    'chevron-left',
    'prev-month',
    'Previous Month',
    'Previous Month (-1m)',
    () => callbacks.onStepViewMonth(-1),
  )

  const selectWrap = document.createElement('div')
  selectWrap.className = 'datepicker-select-wrap'

  const monthSelect = document.createElement('select')
  monthSelect.className = 'custom-datepicker-select'
  monthSelect.setAttribute('aria-label', 'Select Month')
  monthSelect.addEventListener('change', () => {
    callbacks.onSelectMonth(parseInt(monthSelect.value, 10))
  })

  const selectChevron = document.createElement('span')
  selectChevron.className = 'select-chevron'
  selectChevron.innerHTML = svgIcon('chevron-down')

  selectWrap.appendChild(monthSelect)
  selectWrap.appendChild(selectChevron)

  const incMonthBtn = createNavButton(
    'chevron-right',
    'next-month',
    'Next Month',
    'Next Month (+1m)',
    () => callbacks.onStepViewMonth(1),
  )

  monthContainer.appendChild(decMonthBtn)
  monthContainer.appendChild(selectWrap)
  monthContainer.appendChild(incMonthBtn)

  const yearContainer = document.createElement('div')
  yearContainer.className = 'custom-datepicker-year-container'

  const decDecadeBtn = createNavButton(
    'chevrons-left',
    'prev-decade',
    'Previous Decade',
    'Previous 10 Years (-10y)',
    () => callbacks.onStepViewYear(-10),
  )
  const decYearBtn = createNavButton(
    'chevron-left',
    'prev-year',
    'Previous Year',
    'Previous Year (-1y)',
    () => callbacks.onStepViewYear(-1),
  )

  const yearInput = document.createElement('input')
  yearInput.type = 'text'
  yearInput.inputMode = 'numeric'
  yearInput.className = 'custom-datepicker-input'
  yearInput.setAttribute('aria-label', 'Observation Year')
  yearInput.title = 'Click to browse centuries, or type year & press Enter'

  const commitYearInput = () => {
    const raw = yearInput.value.trim()
    const bcToken = (i18n.t('datepicker.bc') || 'BC').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const isBC = new RegExp(`(bc|${bcToken})`, 'i').test(raw)
    const isNegative = !isBC && raw.startsWith('-')
    const num = parseInt(raw.replace(/[^0-9]/g, ''), 10)
    if (!Number.isNaN(num)) {
      const parsedYear = isBC ? -num + 1 : isNegative ? -num : num
      callbacks.onCommitYear(clampEphemerisYear(parsedYear))
    } else {
      yearInput.value = formatYear(callbacks.onGetCurrentViewYear())
    }
  }

  yearInput.addEventListener('click', (e) => {
    e.stopPropagation()
    callbacks.onOpenYearModal()
  })
  yearInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      e.stopPropagation()
      commitYearInput()
      yearInput.blur()
    }
  })
  yearInput.addEventListener('change', () => commitYearInput())
  yearInput.addEventListener('focus', () => yearInput.select())

  const incYearBtn = createNavButton(
    'chevron-right',
    'next-year',
    'Next Year',
    'Next Year (+1y)',
    () => callbacks.onStepViewYear(1),
  )
  const incDecadeBtn = createNavButton(
    'chevrons-right',
    'next-decade',
    'Next Decade',
    'Next 10 Years (+10y)',
    () => callbacks.onStepViewYear(10),
  )

  yearContainer.appendChild(decDecadeBtn)
  yearContainer.appendChild(decYearBtn)
  yearContainer.appendChild(yearInput)
  yearContainer.appendChild(incYearBtn)
  yearContainer.appendChild(incDecadeBtn)

  header.appendChild(monthContainer)
  header.appendChild(yearContainer)

  return {
    element: header,
    monthSelect,
    yearInput,
    decMonthBtn,
    incMonthBtn,
    decDecadeBtn,
    decYearBtn,
    incYearBtn,
    incDecadeBtn,
  }
}

const SCRUB_STEPS: ReadonlyArray<{
  sign: '-' | '+'
  amount: number
  unitKey: 'day' | 'year'
  tooltipKey: string
  fallbackTooltip: string
  modifier: (d: Date) => void
  dividerAfter?: boolean
}> = [
  {
    sign: '-',
    amount: 100,
    unitKey: 'year',
    tooltipKey: 'datepicker.scrubTooltips.minus100y',
    fallbackTooltip: 'Step ephemeris -100 years',
    modifier: (d) => d.setUTCFullYear(d.getUTCFullYear() - 100),
  },
  {
    sign: '-',
    amount: 10,
    unitKey: 'year',
    tooltipKey: 'datepicker.scrubTooltips.minus10y',
    fallbackTooltip: 'Step ephemeris -10 years',
    modifier: (d) => d.setUTCFullYear(d.getUTCFullYear() - 10),
  },
  {
    sign: '-',
    amount: 1,
    unitKey: 'year',
    tooltipKey: 'datepicker.scrubTooltips.minus1y',
    fallbackTooltip: 'Step ephemeris -1 year',
    modifier: (d) => d.setUTCFullYear(d.getUTCFullYear() - 1),
  },
  {
    sign: '-',
    amount: 1,
    unitKey: 'day',
    tooltipKey: 'datepicker.scrubTooltips.minus1d',
    fallbackTooltip: 'Step ephemeris -1 day',
    modifier: (d) => d.setUTCDate(d.getUTCDate() - 1),
    dividerAfter: true,
  },
  {
    sign: '+',
    amount: 1,
    unitKey: 'day',
    tooltipKey: 'datepicker.scrubTooltips.plus1d',
    fallbackTooltip: 'Step ephemeris +1 day',
    modifier: (d) => d.setUTCDate(d.getUTCDate() + 1),
  },
  {
    sign: '+',
    amount: 1,
    unitKey: 'year',
    tooltipKey: 'datepicker.scrubTooltips.plus1y',
    fallbackTooltip: 'Step ephemeris +1 year',
    modifier: (d) => d.setUTCFullYear(d.getUTCFullYear() + 1),
  },
  {
    sign: '+',
    amount: 10,
    unitKey: 'year',
    tooltipKey: 'datepicker.scrubTooltips.plus10y',
    fallbackTooltip: 'Step ephemeris +10 years',
    modifier: (d) => d.setUTCFullYear(d.getUTCFullYear() + 10),
  },
  {
    sign: '+',
    amount: 100,
    unitKey: 'year',
    tooltipKey: 'datepicker.scrubTooltips.plus100y',
    fallbackTooltip: 'Step ephemeris +100 years',
    modifier: (d) => d.setUTCFullYear(d.getUTCFullYear() + 100),
  },
]

export function buildScrubBar(callbacks: DatePickerBuilderCallbacks): {
  element: HTMLElement
  scrubBtnItems: ScrubBtnItem[]
} {
  const scrubBar = document.createElement('div')
  scrubBar.className = 'datepicker-scrub-bar'
  const scrubBtnItems: ScrubBtnItem[] = []

  SCRUB_STEPS.forEach((step) => {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'scrub-step-btn'
    btn.textContent = `${step.sign}${step.amount}${step.unitKey === 'day' ? 'd' : 'y'}`
    btn.title = step.fallbackTooltip
    btn.onclick = (e) => {
      e.stopPropagation()
      callbacks.onScrubDate(step.modifier)
    }
    scrubBar.appendChild(btn)
    scrubBtnItems.push({
      btn,
      sign: step.sign,
      amount: step.amount,
      unitKey: step.unitKey,
      tooltipKey: step.tooltipKey,
      fallbackTooltip: step.fallbackTooltip,
    })

    if (step.dividerAfter) {
      const scrubDivider = document.createElement('span')
      scrubDivider.className = 'scrub-divider'
      scrubDivider.setAttribute('aria-hidden', 'true')
      scrubBar.appendChild(scrubDivider)
    }
  })

  return { element: scrubBar, scrubBtnItems }
}

export function buildMilestonesSection(callbacks: DatePickerBuilderCallbacks): {
  element: HTMLElement
  milestoneHeaderTitleEl: HTMLElement
  milestoneChipEls: MilestoneChipItem[]
} {
  const milestonesWrap = document.createElement('div')
  milestonesWrap.className = 'datepicker-milestones-section'

  const milestoneHeader = document.createElement('div')
  milestoneHeader.className = 'milestone-section-title'
  const milestoneIconSpan = document.createElement('span')
  milestoneIconSpan.className = 'milestone-title-icon'
  milestoneIconSpan.innerHTML = svgIcon('rocket')
  const milestoneHeaderTitleEl = document.createElement('span')
  milestoneHeader.appendChild(milestoneIconSpan)
  milestoneHeader.appendChild(milestoneHeaderTitleEl)
  milestonesWrap.appendChild(milestoneHeader)

  const chipsContainer = document.createElement('div')
  chipsContainer.className = 'datepicker-milestone-chips'
  const milestoneChipEls: MilestoneChipItem[] = []

  HISTORICAL_SPACE_EVENTS.filter((evt) => evt.showInCalendar !== false).forEach((evt) => {
    const chip = document.createElement('button')
    chip.type = 'button'
    chip.className = 'milestone-chip'
    chip.dataset.missionId = evt.id

    const iconSpan = document.createElement('span')
    iconSpan.className = 'chip-icon'
    iconSpan.innerHTML = svgIcon(evt.iconName)

    const labelEl = document.createElement('span')
    labelEl.className = 'chip-label'

    const yearEl = document.createElement('span')
    yearEl.className = 'chip-year'
    yearEl.textContent = String(evt.date.getUTCFullYear())

    chip.appendChild(iconSpan)
    chip.appendChild(labelEl)
    chip.appendChild(yearEl)

    chip.onclick = (e) => {
      e.stopPropagation()
      callbacks.onSelectMilestone(evt)
    }

    chipsContainer.appendChild(chip)
    milestoneChipEls.push({ evt, chip, labelEl })
  })

  milestonesWrap.appendChild(chipsContainer)
  return { element: milestonesWrap, milestoneHeaderTitleEl, milestoneChipEls }
}
