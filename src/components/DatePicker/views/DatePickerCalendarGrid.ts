import { tr } from '../ephemeris/DatePickerEphemeris'

const POPUP_MOBILE_BREAKPOINT_PX = 520
const DEFAULT_POPUP_WIDTH_PX = 368
const DEFAULT_POPUP_HEIGHT_PX = 540
const POPUP_MARGIN_PX = 12
const POPUP_OFFSET_Y_PX = 8

export interface CalendarGridCallbacks {
  onSelectDate: (date: Date, syncView: boolean) => void
  onNavigateByDays: (currentDay: number, deltaDays: number) => void
}

function createTrailingSlot(
  dayNum: number,
  title: string,
  targetYear: number,
  targetMonth: number,
  onSelectDate: (date: Date, syncView: boolean) => void,
): HTMLElement {
  const slot = document.createElement('div')
  slot.textContent = dayNum.toString()
  slot.className = 'datepicker-day-slot trailing'
  slot.setAttribute('role', 'button')
  slot.setAttribute('tabindex', '-1')
  slot.title = title

  const activate = (e: Event) => {
    e.stopPropagation()
    onSelectDate(new Date(Date.UTC(targetYear, targetMonth, dayNum, 12, 0, 0)), true)
  }
  slot.onclick = activate
  slot.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      activate(e)
    }
  })
  return slot
}

export function focusCalendarDayCell(daysGridElement: HTMLElement, dayNumber: number): void {
  const cells = daysGridElement.querySelectorAll<HTMLElement>('.datepicker-day-cell')
  cells[dayNumber - 1]?.focus()
}

export function positionDatePickerPopup(
  displayElement: HTMLElement,
  popupElement: HTMLElement,
  reanchor: boolean = true,
): void {
  if (window.innerWidth <= POPUP_MOBILE_BREAKPOINT_PX) {
    popupElement.style.left = ''
    popupElement.style.top = ''
    return
  }

  const rect = displayElement.getBoundingClientRect()
  const popupWidth = popupElement.offsetWidth || DEFAULT_POPUP_WIDTH_PX
  const popupHeight = popupElement.offsetHeight || DEFAULT_POPUP_HEIGHT_PX
  const margin = POPUP_MARGIN_PX

  const maxLeft = Math.max(margin, window.innerWidth - popupWidth - margin)
  const centeredLeft = rect.left + rect.width / 2 - popupWidth / 2
  const finalLeft = Math.max(margin, Math.min(centeredLeft, maxLeft))

  let finalTop: number
  const existingTop = parseFloat(popupElement.style.top)
  if (!reanchor && !Number.isNaN(existingTop)) {
    finalTop =
      existingTop + popupHeight > window.innerHeight - margin
        ? Math.max(margin, window.innerHeight - popupHeight - margin)
        : existingTop
  } else {
    finalTop = rect.bottom + POPUP_OFFSET_Y_PX
    if (finalTop + popupHeight > window.innerHeight - margin) {
      finalTop =
        rect.top - popupHeight - POPUP_OFFSET_Y_PX >= margin
          ? rect.top - popupHeight - POPUP_OFFSET_Y_PX
          : Math.max(margin, window.innerHeight - popupHeight - margin)
    }
  }

  popupElement.style.left = `${Math.round(finalLeft)}px`
  popupElement.style.top = `${Math.round(finalTop)}px`
}

export function renderCalendarDaysGrid(
  daysGridElement: HTMLElement,
  viewDate: Date,
  currentDate: Date,
  callbacks: CalendarGridCallbacks,
): void {
  const fragment = document.createDocumentFragment()

  const year = viewDate.getUTCFullYear()
  const month = viewDate.getUTCMonth()
  const curY = currentDate.getUTCFullYear()
  const curM = currentDate.getUTCMonth()
  const curD = currentDate.getUTCDate()

  const firstDayOfMonth = new Date(Date.UTC(year, month, 1))
  const startDayOfWeek = firstDayOfMonth.getUTCDay()
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  const prevMonthLastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()

  // 1. Previous month trailing days (uses 'datepicker-day-slot trailing', NOT 'datepicker-day-cell')
  for (let i = startDayOfWeek - 1; i >= 0; i--) {
    const prevDayNum = prevMonthLastDay - i
    const title = tr('datepicker.prevMonthDay', `Previous month: day ${prevDayNum}`, {
      day: prevDayNum,
    })
    fragment.appendChild(
      createTrailingSlot(prevDayNum, title, year, month - 1, callbacks.onSelectDate),
    )
  }

  const now = new Date()
  const isCurrentRealMonth = now.getUTCFullYear() === year && now.getUTCMonth() === month
  const realTodayDate = now.getUTCDate()

  // 2. Current Month Days
  for (let i = 1; i <= daysInMonth; i++) {
    const dayEl = document.createElement('div')
    dayEl.textContent = i.toString()
    dayEl.className = 'datepicker-day-cell'
    dayEl.setAttribute('role', 'button')
    dayEl.setAttribute('tabindex', '0')

    if (isCurrentRealMonth && i === realTodayDate) {
      dayEl.classList.add('is-today')
      dayEl.title = tr('datepicker.realTimeToday', 'Real-Time Today')
    }

    const isSelected = curY === year && curM === month && curD === i
    if (isSelected) {
      dayEl.classList.add('active')
      dayEl.setAttribute('aria-current', 'date')
    }

    const activateDay = (e: Event) => {
      e.stopPropagation()
      callbacks.onSelectDate(new Date(Date.UTC(year, month, i, 12, 0, 0)), false)
    }
    dayEl.addEventListener('click', activateDay)
    dayEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        activateDay(e)
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        callbacks.onNavigateByDays(i, -1)
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        callbacks.onNavigateByDays(i, 1)
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        callbacks.onNavigateByDays(i, -7)
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        callbacks.onNavigateByDays(i, 7)
      }
    })

    fragment.appendChild(dayEl)
  }

  // 3. Next month trailing days to complete a clean grid
  const totalSlotsFilled = startDayOfWeek + daysInMonth
  const remainingSlots = (7 - (totalSlotsFilled % 7)) % 7
  for (let nextDay = 1; nextDay <= remainingSlots; nextDay++) {
    const title = tr('datepicker.nextMonthDay', `Next month: day ${nextDay}`, { day: nextDay })
    fragment.appendChild(
      createTrailingSlot(nextDay, title, year, month + 1, callbacks.onSelectDate),
    )
  }

  daysGridElement.replaceChildren(fragment)
}
