import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createMockCanvasContext } from '../../test/canvas-mock'
import { NotFoundStarfield } from './NotFoundStarfield'

function setViewport(width: number, height: number, dpr: number): void {
  Object.defineProperty(window, 'innerWidth', { value: width, configurable: true })
  Object.defineProperty(window, 'innerHeight', { value: height, configurable: true })
  Object.defineProperty(window, 'devicePixelRatio', { value: dpr, configurable: true })
}

function setDocumentHidden(hidden: boolean): void {
  Object.defineProperty(document, 'hidden', { value: hidden, configurable: true })
}

describe('NotFoundStarfield', () => {
  const originalWidth = window.innerWidth
  const originalHeight = window.innerHeight
  const originalDpr = window.devicePixelRatio

  beforeEach(() => {
    setViewport(1280, 800, 1)
    setDocumentHidden(false)
  })

  afterEach(() => {
    setViewport(originalWidth, originalHeight, originalDpr)
    setDocumentHidden(false)
    vi.restoreAllMocks()
  })

  it('draws a static DPR-clamped frame in reduced-motion mode and redraws on resize', () => {
    setViewport(1000, 500, 3)
    const canvas = document.createElement('canvas')
    const mockCtx = createMockCanvasContext()
    vi.spyOn(canvas, 'getContext').mockReturnValue(mockCtx as unknown as never)
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame')

    const starfield = new NotFoundStarfield(canvas, true)

    expect(rafSpy).not.toHaveBeenCalled()
    expect(canvas.width).toBe(2000)
    expect(canvas.height).toBe(1000)
    expect(canvas.style.width).toBe('1000px')
    expect(canvas.style.height).toBe('500px')
    expect(mockCtx.setTransform).toHaveBeenCalledWith(2, 0, 0, 2, 0, 0)
    expect(mockCtx.clearRect).toHaveBeenCalledTimes(1)
    expect(mockCtx.arc).toHaveBeenCalled()

    // Fallback dimensions when viewport reports 0 and dpr is 0
    setViewport(0, 0, 0)
    window.dispatchEvent(new Event('resize'))
    expect(canvas.width).toBe(1280)
    expect(canvas.height).toBe(800)
    expect(mockCtx.setTransform).toHaveBeenLastCalledWith(1, 0, 0, 1, 0, 0)
    expect(mockCtx.clearRect).toHaveBeenCalledTimes(2)

    // Dispose detaches resize listener and is idempotent
    starfield.dispose()
    starfield.dispose()
    window.dispatchEvent(new Event('resize'))
    expect(mockCtx.clearRect).toHaveBeenCalledTimes(2)
  })

  it('animates via RAF with pointer parallax wrapping and pauses/resumes on visibilitychange', () => {
    setViewport(100, 100, 1)
    const canvas = document.createElement('canvas')
    const mockCtx = createMockCanvasContext()
    vi.spyOn(canvas, 'getContext').mockReturnValue(mockCtx as unknown as never)

    const rafCallbacks = new Map<number, FrameRequestCallback>()
    let nextId = 1
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      const id = nextId++
      rafCallbacks.set(id, cb)
      return id
    })
    const cancelSpy = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
      rafCallbacks.delete(id)
    })

    const starfield = new NotFoundStarfield(canvas, false)
    expect(rafCallbacks.size).toBe(1)

    // Extreme negative/positive pointer coordinates verify wrapCoordinate keeps stars in [0, span)
    const pointerEvent = new Event('pointermove') as PointerEvent
    Object.defineProperty(pointerEvent, 'clientX', { value: 5000 })
    Object.defineProperty(pointerEvent, 'clientY', { value: -5000 })
    window.dispatchEvent(pointerEvent)

    const firstId = Array.from(rafCallbacks.keys())[0]
    const firstTick = rafCallbacks.get(firstId)!
    rafCallbacks.delete(firstId)
    firstTick(1000)

    expect(mockCtx.clearRect).toHaveBeenCalledTimes(1)
    for (const call of mockCtx.arc.mock.calls) {
      const [x, y] = call as [number, number]
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThan(100)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(y).toBeLessThan(100)
    }
    expect(rafCallbacks.size).toBe(1)

    // Hide document -> cancels pending RAF
    setDocumentHidden(true)
    document.dispatchEvent(new Event('visibilitychange'))
    expect(cancelSpy).toHaveBeenCalledTimes(1)
    expect(rafCallbacks.size).toBe(0)

    // Hidden again while rafId is already null -> no extra cancel
    document.dispatchEvent(new Event('visibilitychange'))
    expect(cancelSpy).toHaveBeenCalledTimes(1)

    // Show document -> resumes RAF
    setDocumentHidden(false)
    document.dispatchEvent(new Event('visibilitychange'))
    expect(rafCallbacks.size).toBe(1)

    // Tick executing while hidden returns early and clears rafId
    const queuedId = Array.from(rafCallbacks.keys())[0]
    const queuedTick = rafCallbacks.get(queuedId)!
    rafCallbacks.delete(queuedId)
    setDocumentHidden(true)
    queuedTick(2000)
    expect(mockCtx.clearRect).toHaveBeenCalledTimes(1)
    expect(rafCallbacks.size).toBe(0)

    // Resume then dispose cancels active RAF
    setDocumentHidden(false)
    document.dispatchEvent(new Event('visibilitychange'))
    expect(rafCallbacks.size).toBe(1)
    starfield.dispose()
    expect(rafCallbacks.size).toBe(0)
  })

  it('skips initial RAF when tab starts hidden and tolerates unavailable 2D contexts', () => {
    setDocumentHidden(true)
    const hiddenCanvas = document.createElement('canvas')
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame')
    const hiddenStarfield = new NotFoundStarfield(hiddenCanvas, false)
    expect(rafSpy).not.toHaveBeenCalled()
    hiddenStarfield.dispose()

    setDocumentHidden(false)
    const nullCanvas = document.createElement('canvas')
    vi.spyOn(nullCanvas, 'getContext').mockReturnValue(null)
    const nullStarfield = new NotFoundStarfield(nullCanvas, false)
    expect(() => nullStarfield.dispose()).not.toThrow()

    const throwingCanvas = document.createElement('canvas')
    vi.spyOn(throwingCanvas, 'getContext').mockImplementation(() => {
      throw new Error('2D context unavailable')
    })
    const throwingStarfield = new NotFoundStarfield(throwingCanvas, false)
    expect(() => throwingStarfield.dispose()).not.toThrow()
  })
})
