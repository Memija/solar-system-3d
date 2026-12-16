import { i18n } from '../../../i18n'
import { stripLeadingEmoji, svgIcon } from '../../../utils/ui'
import { CustomDatePicker } from '../../DatePicker'
import { SceneManager } from '../../Scene/SceneManager'

export interface TransportDeckDomOptions {
  initialDate: Date
  initialScale: number
  initialSpeedLabel: string
  onDateChange: (newDate: Date) => void
  onDatePickerOpen: () => void
  onSnapToLive: () => void
  onSlowDown: () => void
  onTogglePause: () => void
  onSpeedUp: () => void
}

export interface TransportDeckElements {
  panel: HTMLElement
  dateLabel: HTMLButtonElement
  customDatePicker: CustomDatePicker
  timeBadge: HTMLElement
  timeNumsEl: HTMLElement
  transportDeck: HTMLElement
  slowDownBtn: HTMLButtonElement
  speedBadge: HTMLButtonElement
  speedUpBtn: HTMLButtonElement
  liveIndicator: HTMLElement
  liveTextEl: HTMLElement
}

export function resolveLiveBadgeLabel(): string {
  const liveBadgeVal = i18n.t('ui.liveBadge')
  return liveBadgeVal && liveBadgeVal !== 'ui.liveBadge' ? liveBadgeVal : 'Live 1:1'
}

export function buildDateLabelInnerHtml(): string {
  const simDateText = stripLeadingEmoji(i18n.t('ui.simDate') || '')
  return `<span class="date-clock-icon">${svgIcon('clock')}</span> <span class="date-label-text">${simDateText}</span>`
}

export function buildTransportDeckDom(options: TransportDeckDomOptions): TransportDeckElements {
  const panel = document.createElement('div')
  panel.className = 'date-panel-hud obs-mission-clock'
  panel.style.zIndex = '1000'
  panel.style.pointerEvents = 'auto'

  const mainRow = document.createElement('div')
  mainRow.className = 'date-panel-main-row'

  const dateLabel = document.createElement('button')
  dateLabel.type = 'button'
  dateLabel.className = 'sim-date-label'
  dateLabel.title = i18n.t('datepicker.calendarTitle') || 'Open Mission Calendar'
  dateLabel.innerHTML = buildDateLabelInnerHtml()
  mainRow.appendChild(dateLabel)

  const customDatePicker = new CustomDatePicker(
    options.initialDate,
    options.onDateChange,
    options.onDatePickerOpen,
    { onSnapToLive: options.onSnapToLive, lazyPopup: true },
  )
  dateLabel.onclick = (event: MouseEvent) => {
    event.preventDefault()
    event.stopPropagation()
    customDatePicker.togglePopup()
  }
  mainRow.appendChild(customDatePicker.domElement)

  const timeBadge = document.createElement('div')
  timeBadge.className = 'sim-time-badge'
  timeBadge.title = i18n.t('ui.utcTime')
  const timeNumsEl = document.createElement('span')
  timeNumsEl.className = 'time-nums'
  const timeTzEl = document.createElement('span')
  timeTzEl.className = 'time-tz'
  timeTzEl.textContent = 'UTC'
  timeBadge.appendChild(timeNumsEl)
  timeBadge.appendChild(document.createTextNode(' '))
  timeBadge.appendChild(timeTzEl)
  mainRow.appendChild(timeBadge)

  const transportDeck = document.createElement('div')
  transportDeck.className = 'sim-transport-deck'
  transportDeck.setAttribute('role', 'group')
  transportDeck.setAttribute(
    'aria-label',
    i18n.t('controls.sections.simulationSpeed') || 'Simulation Speed',
  )

  const slowDownBtn = document.createElement('button')
  slowDownBtn.type = 'button'
  slowDownBtn.id = 'simSlowDownBtn'
  slowDownBtn.className = 'sim-transport-btn sim-speed-down-btn'
  const slowDownTitle = i18n.t('ui.speedSlowDown') || 'Slow Down Simulation ([ / -)'
  slowDownBtn.title = slowDownTitle
  slowDownBtn.setAttribute('aria-label', slowDownTitle)
  slowDownBtn.innerHTML = svgIcon('rewind', 'obs-svg-icon transport-svg-icon')
  slowDownBtn.onclick = (event: MouseEvent) => {
    event.stopPropagation()
    options.onSlowDown()
  }
  transportDeck.appendChild(slowDownBtn)

  const speedBadge = document.createElement('button')
  speedBadge.type = 'button'
  speedBadge.className = 'sim-speed-badge'
  const isPaused = options.initialScale === 0
  const isInitialRealTime =
    !isPaused && options.initialScale <= SceneManager.SPEED_PRESETS.realTime * 1.5
  const pausedLabel = i18n.t('controls.speedPresets.paused') || 'Paused'
  speedBadge.innerHTML = isPaused
    ? `<span class="speed-glyph" aria-hidden="true">⏸</span> <span class="speed-text">${pausedLabel}</span>`
    : `<span class="speed-glyph" aria-hidden="true">▶</span> <span class="speed-text">${options.initialSpeedLabel}</span>`
  if (isPaused) {
    speedBadge.classList.add('paused')
  }
  speedBadge.onclick = () => options.onTogglePause()
  transportDeck.appendChild(speedBadge)

  const speedUpBtn = document.createElement('button')
  speedUpBtn.type = 'button'
  speedUpBtn.id = 'simSpeedUpBtn'
  speedUpBtn.className = 'sim-transport-btn sim-speed-up-btn'
  const speedUpTitle = i18n.t('ui.speedSpeedUp') || 'Speed Up Simulation (] / +)'
  speedUpBtn.title = speedUpTitle
  speedUpBtn.setAttribute('aria-label', speedUpTitle)
  speedUpBtn.innerHTML = svgIcon('fast-forward', 'obs-svg-icon transport-svg-icon')
  speedUpBtn.onclick = (event: MouseEvent) => {
    event.stopPropagation()
    options.onSpeedUp()
  }
  transportDeck.appendChild(speedUpBtn)

  mainRow.appendChild(transportDeck)

  const liveIndicator = document.createElement('div')
  liveIndicator.className = 'sim-live-indicator'
  liveIndicator.title = i18n.t('ui.liveRealTime')
  const liveDotEl = document.createElement('span')
  liveDotEl.className = 'live-pulse-dot'
  const liveTextEl = document.createElement('span')
  liveTextEl.className = 'live-text'
  liveTextEl.textContent = resolveLiveBadgeLabel()
  liveIndicator.appendChild(liveDotEl)
  liveIndicator.appendChild(liveTextEl)
  liveIndicator.style.display = isInitialRealTime ? 'inline-flex' : 'none'
  mainRow.appendChild(liveIndicator)

  panel.appendChild(mainRow)

  return {
    panel,
    dateLabel,
    customDatePicker,
    timeBadge,
    timeNumsEl,
    transportDeck,
    slowDownBtn,
    speedBadge,
    speedUpBtn,
    liveIndicator,
    liveTextEl,
  }
}
