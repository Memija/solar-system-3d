import { svgIcon } from '../../utils/ui/svg-icons'
import { formatYear, tr } from './DatePickerEphemeris'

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

export class DatePickerYearModal {
  public readonly element: HTMLElement
  public isOpen: boolean = false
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
    this.isOpen = true
    this.element.style.display = 'block'
    this.element.style.zIndex = '3000'
    this.state = 'CENTURY'
    this.baseYear = currentViewYear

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
    const modalWidth = this.element.offsetWidth || 268
    const modalHeight = this.element.offsetHeight || 248
    const margin = 12

    const maxLeft = Math.max(margin, window.innerWidth - modalWidth - margin)
    const centeredLeft = rect.left + rect.width / 2 - modalWidth / 2
    const finalLeft = Math.max(margin, Math.min(centeredLeft, maxLeft))

    let finalTop = rect.bottom + 8
    if (
      finalTop + modalHeight > window.innerHeight - margin &&
      rect.top - modalHeight - 8 >= margin
    ) {
      finalTop = rect.top - modalHeight - 8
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
    this.element.innerHTML = ''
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

    titleBtn.appendChild(levelSpan)
    titleBtn.appendChild(titleSpan)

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

    rightControls.appendChild(nextBtn)
    rightControls.appendChild(closeModalBtn)

    header.appendChild(prevBtn)
    header.appendChild(titleBtn)
    header.appendChild(rightControls)
    this.element.appendChild(header)

    const grid = document.createElement('div')
    grid.className = 'datepicker-modal-grid'
    this.element.appendChild(grid)

    const { items, onSelect } = this.configureLevel(
      levelSpan,
      titleSpan,
      titleBtn,
      prevBtn,
      nextBtn,
    )
    this.renderGridCells(grid, items, onSelect)
  }

  private configureLevel(
    levelSpan: HTMLElement,
    titleSpan: HTMLElement,
    titleBtn: HTMLButtonElement,
    prevBtn: HTMLButtonElement,
    nextBtn: HTMLButtonElement,
  ): { items: YearMatrixItem[]; onSelect: (val: number) => void } {
    const items: YearMatrixItem[] = []

    if (this.state === 'CENTURY') {
      const startYear = Math.floor(this.baseYear / 1000) * 1000
      levelSpan.textContent = tr('datepicker.century', 'Century')
      titleSpan.textContent = `${formatYear(startYear)} – ${formatYear(startYear + 999)}`
      titleBtn.disabled = true

      prevBtn.onclick = (e) => {
        e.stopPropagation()
        this.baseYear -= 1000
        this.render()
      }
      nextBtn.onclick = (e) => {
        e.stopPropagation()
        this.baseYear += 1000
        this.render()
      }

      for (let i = -1; i <= 10; i++) {
        const cellYear = startYear + i * 100
        let cellLabel: string
        if (cellYear <= 0) {
          cellLabel = formatYear(cellYear)
        } else {
          const endShort = String((cellYear + 99) % 100).padStart(2, '0')
          cellLabel = tr('datepicker.centuryFormat', '{year}s', {
            year: String(cellYear),
            endShort,
          })
        }
        items.push({ label: cellLabel, value: cellYear, isOutOfRange: i < 0 || i === 10 })
      }

      return {
        items,
        onSelect: (val) => {
          this.baseYear = val
          this.state = 'DECADE'
          this.render()
        },
      }
    }

    if (this.state === 'DECADE') {
      const startYear = Math.floor(this.baseYear / 100) * 100
      levelSpan.textContent = tr('datepicker.decade', 'Decade')
      titleSpan.textContent = `${formatYear(startYear)} – ${formatYear(startYear + 99)}`
      titleBtn.title = tr('datepicker.zoomOutToCenturies', 'Zoom out to centuries')
      titleBtn.onclick = (e) => {
        e.stopPropagation()
        this.state = 'CENTURY'
        this.render()
      }

      prevBtn.onclick = (e) => {
        e.stopPropagation()
        this.baseYear -= 100
        this.render()
      }
      nextBtn.onclick = (e) => {
        e.stopPropagation()
        this.baseYear += 100
        this.render()
      }

      for (let i = -1; i <= 10; i++) {
        items.push({
          label: `${formatYear(startYear + i * 10)}`,
          value: startYear + i * 10,
          isOutOfRange: i < 0 || i === 10,
        })
      }

      return {
        items,
        onSelect: (val) => {
          this.baseYear = val
          this.state = 'YEAR'
          this.render()
        },
      }
    }

    const startYear = Math.floor(this.baseYear / 10) * 10
    levelSpan.textContent = tr('datepicker.year', 'Year')
    titleSpan.textContent = `${formatYear(startYear)} – ${formatYear(startYear + 9)}`
    titleBtn.title = tr('datepicker.zoomOutToDecades', 'Zoom out to decades')
    titleBtn.onclick = (e) => {
      e.stopPropagation()
      this.state = 'DECADE'
      this.render()
    }

    prevBtn.onclick = (e) => {
      e.stopPropagation()
      this.baseYear -= 10
      this.render()
    }
    nextBtn.onclick = (e) => {
      e.stopPropagation()
      this.baseYear += 10
      this.render()
    }

    for (let i = -1; i <= 10; i++) {
      items.push({
        label: `${formatYear(startYear + i)}`,
        value: startYear + i,
        isOutOfRange: i < 0 || i === 10,
      })
    }

    return {
      items,
      onSelect: (val) => {
        this.callbacks.onSelectYear(val)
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

    items.forEach((item) => {
      const el = document.createElement('div')
      el.textContent = item.label
      el.className = 'datepicker-modal-cell'
      el.setAttribute('role', 'button')
      el.setAttribute('tabindex', '0')

      if (item.isOutOfRange) {
        el.classList.add('out-of-range')
      }

      const isMatch =
        (this.state === 'YEAR' && item.value === activeViewYear) ||
        (this.state === 'DECADE' &&
          activeViewYear >= item.value &&
          activeViewYear < item.value + 10) ||
        (this.state === 'CENTURY' &&
          activeViewYear >= item.value &&
          activeViewYear < item.value + 100)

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

      grid.appendChild(el)
    })
  }

  public dispose(): void {
    this.close()
    if (this.element.parentElement) {
      this.element.parentElement.removeChild(this.element)
    }
  }
}
