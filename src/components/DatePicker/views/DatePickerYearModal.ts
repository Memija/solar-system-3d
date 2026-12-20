import { svgIcon } from '../../../utils/ui/svg-icons'
import { clampEphemerisYear, formatYear, tr } from '../ephemeris/DatePickerEphemeris'

export type YearModalState = 'CENTURY' | 'DECADE' | 'YEAR'

export interface DatePickerYearModalCallbacks {
  getAnchorInput: () => HTMLInputElement
  getViewYear: () => number
  onSelectYear: (year: number) => void
}

interface YearMatrixItem {
  label: string
  value: number
  isOutOfRange?: boolean
}

const MODAL_DEFAULT_WIDTH_PX = 268
const MODAL_DEFAULT_HEIGHT_PX = 248
const MODAL_MARGIN_PX = 12
const MODAL_OFFSET_Y_PX = 8
const MODAL_Z_INDEX = '3000'

export class DatePickerYearModal {
  public readonly element: HTMLElement
  public isOpen: boolean = false
  private isDisposed: boolean = false
  private state: YearModalState = 'YEAR'
  private baseYear: number = new Date().getUTCFullYear()
  private readonly callbacks: DatePickerYearModalCallbacks

  constructor(callbacks: DatePickerYearModalCallbacks) {
    this.callbacks = callbacks
    this.element = document.createElement('div')
    this.element.className = 'custom-datepicker-year-modal'
    this.element.setAttribute('role', 'dialog')
    this.element.setAttribute('aria-label', 'Epoch Year Selector')
    this.element.style.display = 'none'
    document.body.appendChild(this.element)
  }

  public open(currentViewYear: number): void {
    if (this.isDisposed) {
      return
    }
    this.isOpen = true
    this.element.style.display = 'block'
    this.element.style.zIndex = MODAL_Z_INDEX
    this.state = 'CENTURY'
    this.baseYear = clampEphemerisYear(currentViewYear)

    this.render()
    this.position()
  }

  public close(): void {
    this.isOpen = false
    this.element.style.display = 'none'
  }

  public contains(target: Node): boolean {
    return this.element.contains(target)
  }

  public updateAriaLabel(): void {
    this.element.setAttribute(
      'aria-label',
      tr('datepicker.yearSelectorAria', 'Epoch Year Selector'),
    )
  }

  public position(): void {
    const rect = this.callbacks.getAnchorInput().getBoundingClientRect()
    const modalWidth = this.element.offsetWidth || MODAL_DEFAULT_WIDTH_PX
    const modalHeight = this.element.offsetHeight || MODAL_DEFAULT_HEIGHT_PX
    const margin = MODAL_MARGIN_PX

    const maxLeft = Math.max(margin, window.innerWidth - modalWidth - margin)
    const centeredLeft = rect.left + rect.width / 2 - modalWidth / 2
    const finalLeft = Math.max(margin, Math.min(centeredLeft, maxLeft))

    let finalTop = rect.bottom + MODAL_OFFSET_Y_PX
    if (
      finalTop + modalHeight > window.innerHeight - margin &&
      rect.top - modalHeight - MODAL_OFFSET_Y_PX >= margin
    ) {
      finalTop = rect.top - modalHeight - MODAL_OFFSET_Y_PX
    } else {
      finalTop = Math.max(
        margin,
        Math.min(finalTop, Math.max(margin, window.innerHeight - modalHeight - margin)),
      )
    }

    this.element.style.left = `${Math.round(finalLeft)}px`
    this.element.style.top = `${Math.round(finalTop)}px`
  }

  public render(): void {
    this.updateAriaLabel()

    const header = document.createElement('div')
    header.className = 'datepicker-modal-header'

    const prevRangeLabel = tr('datepicker.prevRangeAria', 'Previous Range')
    const prevBtn = document.createElement('button')
    prevBtn.type = 'button'
    prevBtn.innerHTML = svgIcon('chevron-left')
    prevBtn.className = 'custom-datepicker-nav-btn'
    prevBtn.setAttribute('aria-label', prevRangeLabel)
    prevBtn.title = prevRangeLabel

    const titleBtn = document.createElement('button')
    titleBtn.type = 'button'
    titleBtn.className = 'datepicker-modal-title-group'

    const levelSpan = document.createElement('span')
    levelSpan.className = 'datepicker-modal-level'

    const titleSpan = document.createElement('span')
    titleSpan.className = 'datepicker-modal-title'

    titleBtn.append(levelSpan, titleSpan)

    const rightControls = document.createElement('div')
    rightControls.className = 'datepicker-modal-right-controls'

    const nextRangeLabel = tr('datepicker.nextRangeAria', 'Next Range')
    const nextBtn = document.createElement('button')
    nextBtn.type = 'button'
    nextBtn.innerHTML = svgIcon('chevron-right')
    nextBtn.className = 'custom-datepicker-nav-btn'
    nextBtn.setAttribute('aria-label', nextRangeLabel)
    nextBtn.title = nextRangeLabel

    const closeModalBtn = document.createElement('button')
    closeModalBtn.type = 'button'
    closeModalBtn.innerHTML = svgIcon('close')
    closeModalBtn.className = 'datepicker-modal-close'
    closeModalBtn.setAttribute(
      'aria-label',
      tr('datepicker.closeYearModalAria', 'Close Year Matrix'),
    )
    closeModalBtn.title = tr('ui.close', 'Close')
    closeModalBtn.onclick = (e) => {
      e.stopPropagation()
      this.close()
    }

    rightControls.append(nextBtn, closeModalBtn)
    header.append(prevBtn, titleBtn, rightControls)

    const grid = document.createElement('div')
    grid.className = 'datepicker-modal-grid'

    const { items, onSelect } = this.configureLevel(
      levelSpan,
      titleSpan,
      titleBtn,
      prevBtn,
      nextBtn,
    )
    this.renderGridCells(grid, items, onSelect)
    this.element.replaceChildren(header, grid)
  }

  private stepBaseYear(delta: number): void {
    this.baseYear = clampEphemerisYear(this.baseYear + delta)
    this.render()
  }

  private configureLevel(
    levelSpan: HTMLElement,
    titleSpan: HTMLElement,
    titleBtn: HTMLButtonElement,
    prevBtn: HTMLButtonElement,
    nextBtn: HTMLButtonElement,
  ): { items: YearMatrixItem[]; onSelect: (val: number) => void } {
    const items: YearMatrixItem[] = []
    const span = this.state === 'CENTURY' ? 1000 : this.state === 'DECADE' ? 100 : 10
    const cellStep = span / 10
    const startYear = Math.floor(this.baseYear / span) * span

    titleSpan.textContent = `${formatYear(startYear)} – ${formatYear(startYear + span - 1)}`
    prevBtn.onclick = (e) => {
      e.stopPropagation()
      this.stepBaseYear(-span)
    }
    nextBtn.onclick = (e) => {
      e.stopPropagation()
      this.stepBaseYear(span)
    }

    for (let i = -1; i <= 10; i++) {
      const cellYear = startYear + i * cellStep
      let label: string
      if (this.state === 'CENTURY' && cellYear > 0) {
        const endShort = String((cellYear + 99) % 100).padStart(2, '0')
        label = tr('datepicker.centuryFormat', '{year}s', {
          year: String(cellYear),
          endShort,
        })
      } else {
        label = formatYear(cellYear)
      }
      items.push({ label, value: cellYear, isOutOfRange: i < 0 || i === 10 })
    }

    if (this.state === 'CENTURY') {
      levelSpan.textContent = tr('datepicker.century', 'Century')
      titleBtn.disabled = true
      return {
        items,
        onSelect: (val) => {
          this.baseYear = clampEphemerisYear(val)
          this.state = 'DECADE'
          this.render()
        },
      }
    }

    if (this.state === 'DECADE') {
      levelSpan.textContent = tr('datepicker.decade', 'Decade')
      titleBtn.title = tr('datepicker.zoomOutToCenturies', 'Zoom out to centuries')
      titleBtn.onclick = (e) => {
        e.stopPropagation()
        this.state = 'CENTURY'
        this.render()
      }
      return {
        items,
        onSelect: (val) => {
          this.baseYear = clampEphemerisYear(val)
          this.state = 'YEAR'
          this.render()
        },
      }
    }

    levelSpan.textContent = tr('datepicker.year', 'Year')
    titleBtn.title = tr('datepicker.zoomOutToDecades', 'Zoom out to decades')
    titleBtn.onclick = (e) => {
      e.stopPropagation()
      this.state = 'DECADE'
      this.render()
    }
    return {
      items,
      onSelect: (val) => {
        this.callbacks.onSelectYear(clampEphemerisYear(val))
        this.close()
      },
    }
  }

  private renderGridCells(
    grid: HTMLElement,
    items: YearMatrixItem[],
    onSelect: (val: number) => void,
  ): void {
    const activeViewYear = this.callbacks.getViewYear()
    const cellSpan = this.state === 'CENTURY' ? 100 : this.state === 'DECADE' ? 10 : 1
    const fragment = document.createDocumentFragment()

    for (const item of items) {
      const el = document.createElement('div')
      el.textContent = item.label
      el.className = 'datepicker-modal-cell'
      el.setAttribute('role', 'button')
      el.setAttribute('tabindex', '0')

      if (item.isOutOfRange) {
        el.classList.add('out-of-range')
      }

      const isMatch = activeViewYear >= item.value && activeViewYear < item.value + cellSpan
      if (isMatch && !item.isOutOfRange) {
        el.classList.add('active')
      }

      el.addEventListener('click', (e) => {
        e.stopPropagation()
        onSelect(item.value)
      })
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          e.stopPropagation()
          onSelect(item.value)
        }
      })

      fragment.appendChild(el)
    }

    grid.replaceChildren(fragment)
  }

  public dispose(): void {
    if (this.isDisposed) {
      return
    }
    this.isDisposed = true
    this.close()
    if (this.element.parentElement) {
      this.element.parentElement.removeChild(this.element)
    }
  }
}
