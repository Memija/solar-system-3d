import { describe, expect, it, vi } from 'vitest'

import {
  attachSheetDragHandlers,
  positionModalTooltip,
  setupModalGallery,
  setupModalInfoButtons,
} from './ModalInteractions'

describe('ModalInteractions', () => {
  it('handles sheet touch drag gestures and dismisses when pulled beyond threshold', () => {
    const handle = document.createElement('div')
    const modal = document.createElement('div')
    const onDismiss = vi.fn()

    const detach = attachSheetDragHandlers(handle, modal, onDismiss)

    // Touch move/end without active drag are safe no-ops
    const orphanMove = new Event('touchmove') as TouchEvent
    Object.defineProperty(orphanMove, 'touches', { value: [{ clientY: 120 }] })
    handle.dispatchEvent(orphanMove)
    handle.dispatchEvent(new Event('touchend'))
    expect(modal.style.transform).toBe('')

    // Small drag should reset transform without dismissing
    const startSmall = new Event('touchstart') as TouchEvent
    Object.defineProperty(startSmall, 'touches', { value: [{ clientY: 100 }] })
    handle.dispatchEvent(startSmall)

    const moveSmall = new Event('touchmove') as TouchEvent
    Object.defineProperty(moveSmall, 'touches', { value: [{ clientY: 130 }] })
    handle.dispatchEvent(moveSmall)
    expect(modal.style.transform).toBe('translateY(30px)')

    handle.dispatchEvent(new Event('touchend'))
    expect(onDismiss).not.toHaveBeenCalled()
    expect(modal.style.transform).toBe('')

    // Large drag (> 70px) triggers dismiss
    const startLarge = new Event('touchstart') as TouchEvent
    Object.defineProperty(startLarge, 'touches', { value: [{ clientY: 100 }] })
    handle.dispatchEvent(startLarge)

    const moveLarge = new Event('touchmove') as TouchEvent
    Object.defineProperty(moveLarge, 'touches', { value: [{ clientY: 200 }] })
    handle.dispatchEvent(moveLarge)
    handle.dispatchEvent(new Event('touchend'))

    expect(onDismiss).toHaveBeenCalledTimes(1)

    // Detached handler ignores subsequent drags
    detach()
    handle.dispatchEvent(startLarge)
    handle.dispatchEvent(moveLarge)
    handle.dispatchEvent(new Event('touchend'))
    expect(onDismiss).toHaveBeenCalledTimes(1)
  })

  it('expands dossier sheet on upward swipe and collapses or dismisses on downward swipe', () => {
    const handle = document.createElement('div')
    const modal = document.createElement('div')
    modal.className = 'dossier-modal'
    const onDismiss = vi.fn()
    const onSheetStateChange = vi.fn()

    attachSheetDragHandlers(handle, modal, onDismiss, onSheetStateChange)

    const swipe = (fromY: number, toY: number) => {
      const start = new Event('touchstart') as TouchEvent
      Object.defineProperty(start, 'touches', { value: [{ clientY: fromY }] })
      handle.dispatchEvent(start)

      const move = new Event('touchmove') as TouchEvent
      Object.defineProperty(move, 'touches', { value: [{ clientY: toY }] })
      handle.dispatchEvent(move)

      handle.dispatchEvent(new Event('touchend'))
    }

    // Swipe up > 45px expands the bottom sheet
    swipe(400, 320)
    expect(modal.classList.contains('sheet-expanded')).toBe(true)
    expect(onSheetStateChange).toHaveBeenCalledTimes(1)
    expect(onDismiss).not.toHaveBeenCalled()

    // Moderate downward swipe from expanded collapses back to compact sheet without dismissing
    swipe(200, 290)
    expect(modal.classList.contains('sheet-expanded')).toBe(false)
    expect(onSheetStateChange).toHaveBeenCalledTimes(2)
    expect(onDismiss).not.toHaveBeenCalled()

    // Deep downward swipe from expanded (> 160px) dismisses immediately
    swipe(400, 320)
    expect(modal.classList.contains('sheet-expanded')).toBe(true)
    swipe(200, 400)
    expect(modal.classList.contains('sheet-expanded')).toBe(false)
    expect(onDismiss).toHaveBeenCalledTimes(1)
  })

  it('cycles multi-image galleries forward and backward', () => {
    const content = document.createElement('div')
    content.innerHTML = `
      <img class="gallery-img" src="a.jpg" />
      <img class="gallery-img" src="b.jpg" />
      <button class="prev-btn" type="button">Prev</button>
      <button class="next-btn" type="button">Next</button>
    `

    setupModalGallery(content, {
      name: 'Earth',
      description: 'Blue marble',
      images: ['a.jpg', 'b.jpg'],
    })

    const imgs = content.querySelectorAll<HTMLElement>('.gallery-img')
    expect(imgs[0].style.opacity).toBe('1')
    expect(imgs[1].style.opacity).toBe('0')

    content.querySelector<HTMLElement>('.next-btn')!.click()
    expect(imgs[0].style.opacity).toBe('0')
    expect(imgs[1].style.opacity).toBe('1')

    content.querySelector<HTMLElement>('.prev-btn')!.click()
    expect(imgs[0].style.opacity).toBe('1')
    expect(imgs[1].style.opacity).toBe('0')

    // Empty gallery container returns safely without error
    const emptyContent = document.createElement('div')
    expect(() => setupModalGallery(emptyContent, { name: 'Empty', description: '' })).not.toThrow()
  })

  it('positions tooltips within viewport bounds and handles mouse, focus, and touch toggles', () => {
    const content = document.createElement('div')
    content.innerHTML = `<button class="info-btn" data-title="Gravity" data-text="9.8 m/s²">i</button>`
    const tooltip = document.createElement('div')
    document.body.append(content, tooltip)

    const btn = content.querySelector<HTMLElement>('.info-btn')!
    vi.spyOn(btn, 'getBoundingClientRect').mockReturnValue({
      top: 4,
      bottom: 24,
      left: 2,
      right: 22,
      width: 20,
      height: 20,
      x: 2,
      y: 4,
      toJSON: () => ({}),
    })
    Object.defineProperty(tooltip, 'offsetHeight', { value: 60, configurable: true })
    Object.defineProperty(tooltip, 'offsetWidth', { value: 180, configurable: true })

    setupModalInfoButtons(content, tooltip)

    // Mouse hover and leave
    btn.dispatchEvent(new MouseEvent('mouseenter'))
    expect(tooltip.style.display).toBe('block')
    expect(tooltip.textContent).toContain('Gravity')
    btn.dispatchEvent(new MouseEvent('mouseleave'))
    expect(tooltip.style.display).toBe('none')

    // Focus and blur
    btn.dispatchEvent(new FocusEvent('focus'))
    expect(tooltip.style.display).toBe('block')
    btn.dispatchEvent(new FocusEvent('blur'))
    expect(tooltip.style.display).toBe('none')

    // Desktop click opens tooltip directly
    btn.click()
    expect(tooltip.style.display).toBe('block')
    tooltip.style.display = 'none'

    // Touch click toggles visibility
    btn.dispatchEvent(new Event('touchstart'))
    btn.click()
    expect(tooltip.style.display).toBe('block')
    btn.click()
    expect(tooltip.style.display).toBe('none')

    // Right edge clamp check
    vi.spyOn(btn, 'getBoundingClientRect').mockReturnValue({
      top: 120,
      bottom: 140,
      left: window.innerWidth - 5,
      right: window.innerWidth,
      width: 5,
      height: 20,
      x: window.innerWidth - 5,
      y: 120,
      toJSON: () => ({}),
    })
    positionModalTooltip(tooltip, btn)
    expect(parseFloat(tooltip.style.left)).toBeLessThanOrEqual(window.innerWidth)

    content.remove()
    tooltip.remove()
  })
})
