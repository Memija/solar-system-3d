import type { HistoricalSpaceEvent } from '../../../types'
import { svgIcon } from '../../../utils/ui/svg-icons'
import { formatYear, parseYearInput } from '../ephemeris/DatePickerEphemeris'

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
  beacon.setAttribute('aria-hidden', 'true')
  const hudStatusTitleEl = document.createElement('span')
  hudStatusTitleEl.className = 'hud-status-title'
  hudStatus.append(beacon, hudStatusTitleEl)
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

  heroLeft.append(ephemerisBannerDate, jdRow)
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
  liveDot.setAttribute('aria-hidden', 'true')
  const livePillLabelEl = document.createElement('span')
  livePill.append(liveDot, livePillLabelEl)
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
  selectChevron.setAttribute('aria-hidden', 'true')
  selectChevron.innerHTML = svgIcon('chevron-down')

  selectWrap.append(monthSelect, selectChevron)

  const incMonthBtn = createNavButton(
    'chevron-right',
    'next-month',
    'Next Month',
    'Next Month (+1m)',
    () => callbacks.onStepViewMonth(1),
  )

  monthContainer.append(decMonthBtn, selectWrap, incMonthBtn)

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
    const parsedYear = parseYearInput(yearInput.value)
    if (parsedYear !== null) {
      callbacks.onCommitYear(parsedYear)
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

  yearContainer.append(decDecadeBtn, decYearBtn, yearInput, incYearBtn, incDecadeBtn)
  header.append(monthContainer, yearContainer)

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
