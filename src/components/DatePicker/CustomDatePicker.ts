import {
  getLocalizedEventImpact,
  getLocalizedEventName,
  HISTORICAL_SPACE_EVENTS,
} from '../../data/historical-events'
import { i18n } from '../../i18n'
import { EventBus } from '../../store/event-bus'
import type { CustomDatePickerOptions, HistoricalSpaceEvent } from '../../types'
import { focusCalendarDayCell, renderCalendarDaysGrid } from './DatePickerCalendarGrid'
import {
  DatePickerEphemerisTooltip,
  formatHeroBannerDate,
  formatHeroJdReadout,
  formatYear,
  tr,
} from './DatePickerEphemeris'
import type { DatePickerBuilderCallbacks } from './DatePickerHtml'
import {
  buildHeroBanner,
  buildHudBar,
  buildMilestonesSection,
  buildNavigationHeader,
  buildScrubBar,
} from './DatePickerHtml'
import type { DatePickerPopupRefs } from './DatePickerLocalization'
import { applyDatePickerLocalizedLabels } from './DatePickerLocalization'
import { DatePickerYearModal } from './DatePickerYearModal'

export { getLocalizedEventImpact, getLocalizedEventName, HISTORICAL_SPACE_EVENTS }
export type { CustomDatePickerOptions, HistoricalSpaceEvent }

const MS_PER_DAY = 86_400_000

export class CustomDatePicker {
  public domElement: HTMLElement
  public displayElement: HTMLElement
  public popupElement: HTMLElement
  private readonly isPortaled: boolean = false
  private readonly customAriaLabel?: string
  private readonly ariaLabelKey?: string
  private readonly daysGridElement: HTMLElement
  private readonly daysHeader: HTMLElement
  private readonly refs: DatePickerPopupRefs
  private readonly ephemerisTooltip: DatePickerEphemerisTooltip
  private readonly yearModal: DatePickerYearModal

  public currentDate: Date
  private readonly viewDate: Date
  public isOpen: boolean = false

  private readonly onChange: (date: Date) => void
  private readonly onOpen?: () => void
  private readonly onSnapToLive?: (date: Date) => void
  private readonly onClickOutsideBound: (e: MouseEvent) => void
  private readonly onResizeBound: () => void
  private unregisterI18n: (() => void) | null = null
  private lastFormattedDate: string = ''
  private lastUtcDayNumber: number = NaN

  constructor(
    initialDate: Date,
    onChange: (date: Date) => void,
    onOpen?: () => void,
    options?: CustomDatePickerOptions,
  ) {
    this.currentDate = new Date(initialDate.getTime())
    this.viewDate = new Date(initialDate.getTime())
    this.onChange = onChange
    this.onOpen = onOpen
    this.onSnapToLive = options?.onSnapToLive
    this.isPortaled = Boolean(options?.portalContainer)
    this.customAriaLabel = options?.ariaLabel
    this.ariaLabelKey = options?.ariaLabelKey

    this.ephemerisTooltip = new DatePickerEphemerisTooltip(options?.portalContainer || null)
    this.domElement = document.createElement('div')
    this.domElement.className = 'custom-datepicker-container'

    this.displayElement = this.createDisplayElement(options)
    this.domElement.appendChild(this.displayElement)

    this.popupElement = document.createElement('div')
    this.popupElement.className = 'custom-datepicker-popup'
    this.popupElement.setAttribute('role', 'dialog')
    this.popupElement.setAttribute('aria-label', 'Flight Chronometer Calendar')
    this.popupElement.style.display = 'none'

    this.daysHeader = document.createElement('div')
    this.daysHeader.className = 'custom-datepicker-days-header'
    this.daysGridElement = document.createElement('div')
    this.daysGridElement.className = 'custom-datepicker-days-grid'

    this.refs = this.assemblePopup()
    this.populateMonths()
    this.populateWeekdays()

    this.yearModal = new DatePickerYearModal({
      getAnchorInput: () => this.refs.yearInput,
      getViewYear: () => this.viewDate.getUTCFullYear(),
      onSelectYear: (val) => {
        this.viewDate.setUTCDate(1)
        this.viewDate.setUTCFullYear(val)
        this.renderCalendar()
      },
    })

    if (options?.portalContainer) {
      this.popupElement.classList.add('is-portaled')
      options.portalContainer.appendChild(this.popupElement)
    } else {
      this.domElement.appendChild(this.popupElement)
    }

    this.onClickOutsideBound = (e: MouseEvent) => this.handleClickOutside(e)
    document.addEventListener('click', this.onClickOutsideBound)

    this.onResizeBound = () => {
      if (this.isOpen && this.isPortaled) {
        this.updatePopupPosition(true)
      }
      if (this.yearModal.isOpen) {
        this.yearModal.position()
      }
    }
    window.addEventListener('resize', this.onResizeBound)

    this.updateLocalizedLabels()
    this.updateDisplay()

    this.unregisterI18n = i18n.onLanguageChange(() => {
      this.lastUtcDayNumber = NaN
      this.populateMonths()
      this.populateWeekdays()
      this.updateLocalizedLabels()
      if (this.isOpen) {
        this.renderCalendar()
      }
      this.updateDisplay()
      if (this.yearModal.isOpen) {
        this.yearModal.render()
      }
    })
  }

  private createDisplayElement(options?: CustomDatePickerOptions): HTMLElement {
    const display = document.createElement('div')
    display.className = 'custom-datepicker-display'
    if (options?.displayId) {
      display.id = options.displayId
    }
    display.title = 'Click to open Flight Chronometer & Ephemeris Calendar'
    display.setAttribute('role', 'button')
    display.setAttribute('tabindex', '0')
    display.setAttribute('aria-haspopup', 'dialog')
    display.setAttribute('aria-expanded', 'false')
    display.setAttribute('aria-label', options?.ariaLabel || 'Flight Chronometer Date')

    display.addEventListener('click', (e) => {
      e.stopPropagation()
      this.togglePopup()
    })
    display.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        e.stopPropagation()
        this.togglePopup()
      }
    })
    return display
  }

  private assemblePopup(): DatePickerPopupRefs {
    const callbacks: DatePickerBuilderCallbacks = {
      onShowEphemerisTooltip: (targetEl) => this.showEphemerisTooltip(targetEl),
      onHideEphemerisTooltip: () => this.hideEphemerisTooltip(),
      onClosePopup: () => this.closePopup(),
      onReturnToActiveMonth: () => {
        this.viewDate.setTime(this.currentDate.getTime())
        this.renderCalendar()
      },
      onSnapToToday: () => {
        const now = new Date()
        this.setDate(now)
        this.onChange(now)
        this.onSnapToLive?.(now)
        this.closePopup()
      },
      onStepViewMonth: (deltaMonths) => {
        this.viewDate.setUTCDate(1)
        this.viewDate.setUTCMonth(this.viewDate.getUTCMonth() + deltaMonths)
        this.refs.monthSelect.value = this.viewDate.getUTCMonth().toString()
        this.renderCalendar()
      },
      onSelectMonth: (monthIndex) => {
        this.viewDate.setUTCDate(1)
        this.viewDate.setUTCMonth(monthIndex)
        this.renderCalendar()
      },
      onStepViewYear: (deltaYears) => {
        this.viewDate.setUTCDate(1)
        this.viewDate.setUTCFullYear(this.viewDate.getUTCFullYear() + deltaYears)
        this.renderCalendar()
      },
      onOpenYearModal: () => this.yearModal.open(this.viewDate.getUTCFullYear()),
      onCommitYear: (year) => {
        this.viewDate.setUTCDate(1)
        this.viewDate.setUTCFullYear(year)
        this.renderCalendar()
        this.yearModal.close()
      },
      onGetCurrentViewYear: () => this.viewDate.getUTCFullYear(),
      onScrubDate: (modifier) => {
        const newD = new Date(this.currentDate.getTime())
        modifier(newD)
        this.setDate(newD)
        this.viewDate.setTime(newD.getTime())
        this.onChange(newD)
        this.renderCalendar()
      },
      onSelectMilestone: (evt) => {
        this.setDate(evt.date)
        this.onChange(evt.date)
        this.closePopup()
        if (evt.target) {
          EventBus.emit('select-celestial-body', {
            name: evt.target,
            eventId: evt.id,
            eventName: getLocalizedEventName(evt),
            eventImpact: getLocalizedEventImpact(evt),
          })
        }
      },
    }

    const hud = buildHudBar(callbacks)
    const hero = buildHeroBanner(callbacks)
    const nav = buildNavigationHeader(callbacks)
    const scrub = buildScrubBar(callbacks)
    const milestones = buildMilestonesSection(callbacks)

    this.popupElement.appendChild(hud.element)
    this.popupElement.appendChild(hero.element)
    this.popupElement.appendChild(nav.element)
    this.popupElement.appendChild(scrub.element)
    this.popupElement.appendChild(this.daysHeader)
    this.popupElement.appendChild(this.daysGridElement)
    this.popupElement.appendChild(milestones.element)

    return {
      displayElement: this.displayElement,
      popupElement: this.popupElement,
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

  private handleClickOutside(e: MouseEvent): void {
    const target = e.target as HTMLElement | null
    if (!target || target.closest('.sim-date-label')) {
      return
    }
    if (
      this.isOpen &&
      !this.domElement.contains(target) &&
      !this.popupElement.contains(target) &&
      !this.yearModal.contains(target)
    ) {
      this.closePopup()
    }
    if (
      this.yearModal.isOpen &&
      !this.yearModal.contains(target) &&
      target !== this.refs.yearInput
    ) {
      this.yearModal.close()
    }
  }

  private populateMonths(): void {
    const currentVal = this.refs.monthSelect.value || this.viewDate.getUTCMonth().toString()
    this.refs.monthSelect.innerHTML = ''
    i18n.getMonths().forEach((m, i) => {
      const opt = document.createElement('option')
      opt.value = i.toString()
      opt.textContent = m
      this.refs.monthSelect.appendChild(opt)
    })
    this.refs.monthSelect.value = currentVal
  }

  private populateWeekdays(): void {
    this.daysHeader.innerHTML = ''
    i18n.getWeekdays().forEach((d) => {
      const el = document.createElement('div')
      el.textContent = d
      el.className = 'datepicker-weekday-cell'
      this.daysHeader.appendChild(el)
    })
  }

  private updateLocalizedLabels(): void {
    applyDatePickerLocalizedLabels(this.refs, {
      ariaLabelKey: this.ariaLabelKey,
      customAriaLabel: this.customAriaLabel,
      onRefreshTooltip: () => this.ephemerisTooltip.refreshIfVisible(this.refs.hudEpochTagEl),
    })
    this.yearModal.updateAriaLabel()
  }

  public isYearModalActive(): boolean {
    return this.yearModal.isOpen
  }

  public dismissYearModal(): void {
    this.yearModal.close()
  }

  public setDate(date: Date): void {
    const time = date.getTime()
    this.currentDate.setTime(time)
    const utcDay = Math.floor(time / MS_PER_DAY)
    if (utcDay !== this.lastUtcDayNumber) {
      this.lastUtcDayNumber = utcDay
      this.updateDisplay()
    }
  }

  public togglePopup(): void {
    if (this.isOpen) {
      this.closePopup()
    } else {
      this.openPopup()
    }
  }

  public updatePopupPosition(reanchor: boolean = true): void {
    if (!this.isPortaled || !this.isOpen || typeof window === 'undefined') {
      return
    }

    if (window.innerWidth <= 520) {
      this.popupElement.style.left = ''
      this.popupElement.style.top = ''
      return
    }

    const rect = this.displayElement.getBoundingClientRect()
    const popupWidth = this.popupElement.offsetWidth || 368
    const popupHeight = this.popupElement.offsetHeight || 540
    const margin = 12

    const maxLeft = Math.max(margin, window.innerWidth - popupWidth - margin)
    const centeredLeft = rect.left + rect.width / 2 - popupWidth / 2
    const finalLeft = Math.max(margin, Math.min(centeredLeft, maxLeft))

    let finalTop: number
    const existingTop = parseFloat(this.popupElement.style.top)
    if (!reanchor && !Number.isNaN(existingTop)) {
      finalTop =
        existingTop + popupHeight > window.innerHeight - margin
          ? Math.max(margin, window.innerHeight - popupHeight - margin)
          : existingTop
    } else {
      finalTop = rect.bottom + 8
      if (finalTop + popupHeight > window.innerHeight - margin) {
        finalTop =
          rect.top - popupHeight - 8 >= margin
            ? rect.top - popupHeight - 8
            : Math.max(margin, window.innerHeight - popupHeight - margin)
      }
    }

    this.popupElement.style.left = `${Math.round(finalLeft)}px`
    this.popupElement.style.top = `${Math.round(finalTop)}px`
  }

  public openPopup(): void {
    this.isOpen = true
    this.domElement.classList.add('is-open')
    this.displayElement.setAttribute('aria-expanded', 'true')
    this.domElement.closest('.date-panel-hud')?.classList.add('is-datepicker-open')
    this.domElement
      .closest('.observatory-header-bar, .selection-menu-container')
      ?.classList.add('has-datepicker-open')
    this.popupElement.style.display = 'block'
    this.viewDate.setTime(this.currentDate.getTime())
    this.renderCalendar()
    if (this.isPortaled) {
      this.updatePopupPosition(true)
    }
    this.onOpen?.()
  }

  public showEphemerisTooltip(targetEl: HTMLElement): void {
    this.ephemerisTooltip.show(targetEl)
  }

  public hideEphemerisTooltip(): void {
    this.ephemerisTooltip.hide()
  }

  public closePopup(): void {
    this.isOpen = false
    this.domElement.classList.remove('is-open')
    this.displayElement.setAttribute('aria-expanded', 'false')
    this.domElement.closest('.date-panel-hud')?.classList.remove('is-datepicker-open')
    this.domElement
      .closest('.observatory-header-bar, .selection-menu-container')
      ?.classList.remove('has-datepicker-open')
    this.popupElement.style.display = 'none'
    this.hideEphemerisTooltip()
    this.yearModal.close()
  }

  private navigateFocusByDays(currentDay: number, deltaDays: number): void {
    const target = new Date(
      Date.UTC(
        this.viewDate.getUTCFullYear(),
        this.viewDate.getUTCMonth(),
        currentDay + deltaDays,
        12,
        0,
        0,
      ),
    )
    const targetMonthChanged =
      target.getUTCFullYear() !== this.viewDate.getUTCFullYear() ||
      target.getUTCMonth() !== this.viewDate.getUTCMonth()

    if (targetMonthChanged) {
      this.viewDate.setTime(target.getTime())
      this.viewDate.setUTCDate(1)
      this.renderCalendar()
    }
    focusCalendarDayCell(this.daysGridElement, target.getUTCDate())
  }

  private renderCalendar(): void {
    this.refs.monthSelect.value = this.viewDate.getUTCMonth().toString()
    this.refs.yearInput.value = formatYear(this.viewDate.getUTCFullYear())

    this.refs.ephemerisBannerDate.textContent = formatHeroBannerDate(this.currentDate)
    this.refs.ephemerisBannerJd.textContent = formatHeroJdReadout(this.currentDate)

    const isBrowsingAway =
      this.viewDate.getUTCFullYear() !== this.currentDate.getUTCFullYear() ||
      this.viewDate.getUTCMonth() !== this.currentDate.getUTCMonth()
    this.refs.heroReturnBtn.style.display = isBrowsingAway ? 'inline-flex' : 'none'

    const curY = this.currentDate.getUTCFullYear()
    const curM = this.currentDate.getUTCMonth()
    const curD = this.currentDate.getUTCDate()
    this.refs.milestoneChipEls.forEach(({ evt, chip }) => {
      const isActiveMission =
        evt.date.getUTCFullYear() === curY &&
        evt.date.getUTCMonth() === curM &&
        evt.date.getUTCDate() === curD
      chip.classList.toggle('active', isActiveMission)
    })

    renderCalendarDaysGrid(this.daysGridElement, this.viewDate, this.currentDate, {
      onSelectDate: (date, syncView) => {
        this.setDate(date)
        if (syncView) {
          this.viewDate.setTime(date.getTime())
        }
        this.onChange(date)
        this.closePopup()
      },
      onNavigateByDays: (day, delta) => this.navigateFocusByDays(day, delta),
    })

    if (this.isOpen && this.isPortaled) {
      this.updatePopupPosition(false)
    }
  }

  private updateDisplay(): void {
    this.lastUtcDayNumber = Math.floor(this.currentDate.getTime() / MS_PER_DAY)
    const yyyy = formatYear(this.currentDate.getUTCFullYear())
    const mm = String(this.currentDate.getUTCMonth() + 1).padStart(2, '0')
    const dd = String(this.currentDate.getUTCDate()).padStart(2, '0')
    const formatted = `${yyyy}-${mm}-${dd}`
    if (formatted !== this.lastFormattedDate) {
      this.lastFormattedDate = formatted
      this.displayElement.textContent = formatted
      const baseAria = this.ariaLabelKey
        ? tr(this.ariaLabelKey, this.customAriaLabel || 'Flight Chronometer Date')
        : this.customAriaLabel || tr('datepicker.chronometerDateAria', 'Flight Chronometer Date')
      this.displayElement.setAttribute('aria-label', `${baseAria}: ${formatted}`)
    }
  }

  public dispose(): void {
    this.closePopup()
    this.yearModal.dispose()
    this.ephemerisTooltip.dispose()
    if (this.unregisterI18n) {
      this.unregisterI18n()
      this.unregisterI18n = null
    }
    document.removeEventListener('click', this.onClickOutsideBound)
    window.removeEventListener('resize', this.onResizeBound)
    if (this.popupElement.parentElement) {
      this.popupElement.parentElement.removeChild(this.popupElement)
    }
    if (this.domElement.parentElement) {
      this.domElement.parentElement.removeChild(this.domElement)
    }
  }
}
