import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createObservatoryLoop } from './observatory-loop'

function setDocumentHidden(hidden: boolean): void {
  Object.defineProperty(document, 'hidden', {
    value: hidden,
    configurable: true,
  })
}

describe('createObservatoryLoop', () => {
  let rafQueue: FrameRequestCallback[]
  let nextRafId: number

  beforeEach(() => {
    rafQueue = []
    nextRafId = 1
    setDocumentHidden(false)
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafQueue.push(cb)
      return nextRafId++
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {
      rafQueue = []
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    setDocumentHidden(false)
  })

  it('flushes clock delta on start, runs scene and UI updates, and stops cleanly', () => {
    const getDelta = vi.fn(() => 0.016)
    const sceneUpdate = vi.fn()
    const uiUpdate = vi.fn()

    const loop = createObservatoryLoop({
      sceneManager: { maxFps: 0, clock: { getDelta }, update: sceneUpdate },
      uiManager: { update: uiUpdate },
      isMobileBoot: false,
    })

    loop.start()
    loop.start() // idempotent while running
    expect(getDelta).toHaveBeenCalledTimes(1)
    expect(sceneUpdate).toHaveBeenCalledTimes(1)
    expect(uiUpdate).toHaveBeenCalledTimes(1)
    expect(rafQueue).toHaveLength(1)

    rafQueue.shift()?.(16)
    expect(sceneUpdate).toHaveBeenCalledTimes(2)
    expect(uiUpdate).toHaveBeenCalledTimes(2)

    loop.stop()
    expect(window.cancelAnimationFrame).toHaveBeenCalled()
    loop.dispose()
  })

  it('throttles updates when maxFps or mobile 60 FPS cap is active', () => {
    let now = 100
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    const sceneUpdate = vi.fn()
    const uiUpdate = vi.fn()

    const loop = createObservatoryLoop({
      sceneManager: { maxFps: 30, clock: { getDelta: vi.fn() }, update: sceneUpdate },
      uiManager: { update: uiUpdate },
      isMobileBoot: false,
    })

    loop.start()
    expect(sceneUpdate).toHaveBeenCalledTimes(1)

    // 10ms elapsed < 33.3ms interval -> skipped
    now += 10
    rafQueue.shift()?.(now)
    expect(sceneUpdate).toHaveBeenCalledTimes(1)

    // 35ms elapsed >= 33.3ms interval -> executed
    now += 25
    rafQueue.shift()?.(now)
    expect(sceneUpdate).toHaveBeenCalledTimes(2)

    loop.dispose()
  })

  it('applies 60 FPS cap on mobile when maxFps is 0', () => {
    let now = 100
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    const sceneUpdate = vi.fn()

    const loop = createObservatoryLoop({
      sceneManager: { maxFps: 0, clock: { getDelta: vi.fn() }, update: sceneUpdate },
      uiManager: { update: vi.fn() },
      isMobileBoot: true,
    })

    loop.start()
    expect(sceneUpdate).toHaveBeenCalledTimes(1)

    now += 5
    rafQueue.shift()?.(now)
    expect(sceneUpdate).toHaveBeenCalledTimes(1)

    now += 15
    rafQueue.shift()?.(now)
    expect(sceneUpdate).toHaveBeenCalledTimes(2)

    loop.dispose()
  })

  it('pauses on tab hide and flushes clock delta on resume', () => {
    const getDelta = vi.fn(() => 0.016)
    const sceneUpdate = vi.fn()

    const loop = createObservatoryLoop({
      sceneManager: { maxFps: 0, clock: { getDelta }, update: sceneUpdate },
      uiManager: { update: vi.fn() },
      isMobileBoot: false,
    })

    loop.start()
    expect(sceneUpdate).toHaveBeenCalledTimes(1)

    setDocumentHidden(true)
    document.dispatchEvent(new Event('visibilitychange'))
    expect(window.cancelAnimationFrame).toHaveBeenCalled()

    setDocumentHidden(false)
    document.dispatchEvent(new Event('visibilitychange'))
    expect(getDelta).toHaveBeenCalledTimes(2)
    expect(sceneUpdate).toHaveBeenCalledTimes(2)

    loop.dispose()
    loop.dispose() // idempotent
    loop.start() // no-op after dispose
    expect(sceneUpdate).toHaveBeenCalledTimes(2)
  })
})
