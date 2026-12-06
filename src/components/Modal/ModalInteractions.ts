import type { ModalInputData } from './ModalFormatters'

export function attachSheetDragHandlers(
  dragHandle: HTMLElement,
  modal: HTMLElement,
  onDismiss: () => void,
  onSheetStateChange?: () => void,
): void {
  let startY = 0
  let currentY = 0
  let isDragging = false

  dragHandle.addEventListener(
    'touchstart',
    (e: TouchEvent) => {
      if (e.touches.length > 0) {
        startY = e.touches[0].clientY
        currentY = startY
        isDragging = true
      }
    },
    { passive: true },
  )

  dragHandle.addEventListener(
    'touchmove',
    (e: TouchEvent) => {
      if (!isDragging || e.touches.length === 0) {
        return
      }
      currentY = e.touches[0].clientY
      const delta = currentY - startY
      if (delta > 0) {
        modal.style.transform = `translateY(${delta}px)`
      } else if (delta < 0 && !modal.classList.contains('obs-dialog-modal')) {
        modal.style.transform = `translateY(${Math.max(delta * 0.25, -24)}px)`
      }
    },
    { passive: true },
  )

  const endDrag = () => {
    if (!isDragging) {
      return
    }
    isDragging = false
    const delta = currentY - startY
    const isExpandable = !modal.classList.contains('obs-dialog-modal')
    const isExpanded = modal.classList.contains('sheet-expanded')

    if (isExpandable && delta < -45 && !isExpanded) {
      modal.classList.add('sheet-expanded')
      onSheetStateChange?.()
    } else if (isExpanded && delta > 160) {
      modal.classList.remove('sheet-expanded')
      onDismiss()
    } else if (isExpanded && delta > 50) {
      modal.classList.remove('sheet-expanded')
      onSheetStateChange?.()
    } else if (!isExpanded && delta > 70) {
      onDismiss()
    }
    modal.style.transform = ''
  }

  dragHandle.addEventListener('touchend', endDrag)
  dragHandle.addEventListener('touchcancel', endDrag)
}

export function setupModalGallery<TModal>(
  contentElement: HTMLElement,
  data: ModalInputData<TModal>,
): void {
  const images = contentElement.querySelectorAll<HTMLElement>('.gallery-img')
  if (images.length === 0) {
    return
  }

  const showImage = (index: number) => {
    images.forEach((img, i) => {
      img.style.opacity = i === index ? '1' : '0'
    })
  }

  showImage(0)

  if (data.images && data.images.length > 1) {
    let currentIndex = 0
    const prevBtn = contentElement.querySelector<HTMLElement>('.prev-btn')
    const nextBtn = contentElement.querySelector<HTMLElement>('.next-btn')

    if (prevBtn) {
      prevBtn.onclick = () => {
        currentIndex = (currentIndex - 1 + images.length) % images.length
        showImage(currentIndex)
      }
    }

    if (nextBtn) {
      nextBtn.onclick = () => {
        currentIndex = (currentIndex + 1) % images.length
        showImage(currentIndex)
      }
    }
  }
}

export function positionModalTooltip(tooltipElement: HTMLElement, btn: HTMLElement): void {
  const title = btn.getAttribute('data-title') || ''
  const text = btn.getAttribute('data-text') || ''

  tooltipElement.innerHTML = ''
  const titleDiv = document.createElement('div')
  titleDiv.className = 'modal-tooltip-title'
  titleDiv.textContent = title
  const textDiv = document.createElement('div')
  textDiv.className = 'modal-tooltip-text'
  textDiv.textContent = text
  tooltipElement.appendChild(titleDiv)
  tooltipElement.appendChild(textDiv)
  tooltipElement.style.display = 'block'

  const rect = btn.getBoundingClientRect()

  let top = rect.top - tooltipElement.offsetHeight - 10
  let left = rect.left - tooltipElement.offsetWidth / 2 + rect.width / 2

  if (top < 0) {
    top = rect.bottom + 10
  }

  if (left + tooltipElement.offsetWidth > window.innerWidth) {
    left = window.innerWidth - tooltipElement.offsetWidth - 10
  }

  if (left < 0) {
    left = 10
  }

  tooltipElement.style.top = `${top}px`
  tooltipElement.style.left = `${left}px`
}

export function setupModalInfoButtons(
  contentElement: HTMLElement,
  tooltipElement: HTMLElement,
): void {
  const infoButtons = contentElement.querySelectorAll<HTMLElement>('.info-btn')

  infoButtons.forEach((btn) => {
    let isTouch = false

    btn.addEventListener(
      'touchstart',
      () => {
        isTouch = true
      },
      { passive: true },
    )

    btn.addEventListener('mouseenter', () => {
      if (!isTouch) {
        positionModalTooltip(tooltipElement, btn)
      }
    })

    btn.addEventListener('mouseleave', () => {
      if (!isTouch) {
        tooltipElement.style.display = 'none'
      }
    })

    btn.addEventListener('focus', () => {
      if (!isTouch) {
        positionModalTooltip(tooltipElement, btn)
      }
    })

    btn.addEventListener('blur', () => {
      if (!isTouch) {
        tooltipElement.style.display = 'none'
      }
    })

    btn.addEventListener('click', (e) => {
      e.stopPropagation()
      if (isTouch) {
        const title = btn.getAttribute('data-title') || ''
        const currentTitle = tooltipElement.querySelector('.modal-tooltip-title')?.textContent || ''
        const isCurrentlyShowing =
          tooltipElement.style.display === 'block' && currentTitle === title

        if (isCurrentlyShowing) {
          tooltipElement.style.display = 'none'
        } else {
          positionModalTooltip(tooltipElement, btn)
        }
      } else {
        positionModalTooltip(tooltipElement, btn)
      }
    })
  })
}
