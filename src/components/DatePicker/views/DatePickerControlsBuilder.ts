import { HISTORICAL_SPACE_EVENTS } from '../../../data/historical-events'
import { svgIcon } from '../../../utils/ui/svg-icons'
import type {
  DatePickerPopupRefs,
  MilestoneChipItem,
  ScrubBtnItem,
} from '../ephemeris/DatePickerLocalization'
import type { DatePickerBuilderCallbacks } from './DatePickerHeaderBuilder'
import { buildHeroBanner, buildHudBar, buildNavigationHeader } from './DatePickerHeaderBuilder'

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

  for (const step of SCRUB_STEPS) {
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
  }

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
  milestoneIconSpan.setAttribute('aria-hidden', 'true')
  milestoneIconSpan.innerHTML = svgIcon('rocket')
  const milestoneHeaderTitleEl = document.createElement('span')
  milestoneHeader.append(milestoneIconSpan, milestoneHeaderTitleEl)
  milestonesWrap.appendChild(milestoneHeader)

  const chipsContainer = document.createElement('div')
  chipsContainer.className = 'datepicker-milestone-chips'
  const milestoneChipEls: MilestoneChipItem[] = []

  const calendarEvents = HISTORICAL_SPACE_EVENTS.filter((evt) => evt.showInCalendar !== false)
  for (const evt of calendarEvents) {
    const chip = document.createElement('button')
    chip.type = 'button'
    chip.className = 'milestone-chip'
    chip.dataset.missionId = evt.id

    const iconSpan = document.createElement('span')
    iconSpan.className = 'chip-icon'
    iconSpan.setAttribute('aria-hidden', 'true')
    iconSpan.innerHTML = svgIcon(evt.iconName)

    const labelEl = document.createElement('span')
    labelEl.className = 'chip-label'

    const yearEl = document.createElement('span')
    yearEl.className = 'chip-year'
    yearEl.textContent = String(evt.date.getUTCFullYear())

    chip.append(iconSpan, labelEl, yearEl)

    chip.onclick = (e) => {
      e.stopPropagation()
      callbacks.onSelectMilestone(evt)
    }

    chipsContainer.appendChild(chip)
    milestoneChipEls.push({ evt, chip, labelEl })
  }

  milestonesWrap.appendChild(chipsContainer)
  return { element: milestonesWrap, milestoneHeaderTitleEl, milestoneChipEls }
}

export function assembleDatePickerPopup(params: {
  displayElement: HTMLElement
  popupElement: HTMLElement
  daysHeader: HTMLElement
  daysGridElement: HTMLElement
  callbacks: DatePickerBuilderCallbacks
}): DatePickerPopupRefs {
  const { displayElement, popupElement, daysHeader, daysGridElement, callbacks } = params

  const hud = buildHudBar(callbacks)
  const hero = buildHeroBanner(callbacks)
  const nav = buildNavigationHeader(callbacks)
  const scrub = buildScrubBar(callbacks)
  const milestones = buildMilestonesSection(callbacks)

  popupElement.append(
    hud.element,
    hero.element,
    nav.element,
    scrub.element,
    daysHeader,
    daysGridElement,
    milestones.element,
  )
  popupElement.addEventListener('click', (e) => {
    if (!(e.target as HTMLElement | null)?.closest('[data-option-id="ephemeris"]')) {
      callbacks.onHideEphemerisTooltip()
    }
  })
  popupElement.addEventListener('scroll', () => callbacks.onHideEphemerisTooltip(), {
    passive: true,
  })

  return {
    displayElement,
    popupElement,
    monthSelect: nav.monthSelect,
    yearInput: nav.yearInput,
    ephemerisBannerDate: hero.ephemerisBannerDate,
    ephemerisBannerJd: hero.ephemerisBannerJd,
    heroReturnBtn: hero.heroReturnBtn,
    hudStatusTitleEl: hud.hudStatusTitleEl,
    hudEpochTagEl: hud.hudEpochTagEl,
    closeBtn: hud.closeBtn,
    livePill: hero.livePill,
    livePillLabelEl: hero.livePillLabelEl,
    decMonthBtn: nav.decMonthBtn,
    incMonthBtn: nav.incMonthBtn,
    decDecadeBtn: nav.decDecadeBtn,
    decYearBtn: nav.decYearBtn,
    incYearBtn: nav.incYearBtn,
    incDecadeBtn: nav.incDecadeBtn,
    scrubBtnItems: scrub.scrubBtnItems,
    milestoneHeaderTitleEl: milestones.milestoneHeaderTitleEl,
    milestoneChipEls: milestones.milestoneChipEls,
  }
}
