export interface ObservatoryLoopHost {
  readonly sceneManager: {
    readonly maxFps: number
    readonly clock: { getDelta(): number }
    update(): void
  }
  readonly uiManager: {
    update(): void
  }
  readonly isMobileBoot: boolean
}

export interface ObservatoryLoopHandle {
  start(): void
  stop(): void
  dispose(): void
}

/**
 * Manages the observatory `requestAnimationFrame` render loop with optional FPS throttling
 * and automatic `document.visibilitychange` pause/resume + clock-delta flushing.
 */
export function createObservatoryLoop({
  sceneManager,
  uiManager,
  isMobileBoot,
}: ObservatoryLoopHost): ObservatoryLoopHandle {
  let animationFrameId: number | null = null
  let isAnimating = false
  let isDisposed = false
  let lastFrameTime = 0

  const tick = (): void => {
    if (isDisposed || !isAnimating || document.hidden) {
      animationFrameId = null
      return
    }
    animationFrameId = requestAnimationFrame(tick)

    const effectiveMaxFps = sceneManager.maxFps > 0 ? sceneManager.maxFps : isMobileBoot ? 60 : 0
    if (effectiveMaxFps > 0) {
      const now = performance.now()
      const minInterval = 1000 / effectiveMaxFps
      if (lastFrameTime === 0) {
        lastFrameTime = now
      } else {
        const elapsed = now - lastFrameTime
        if (elapsed < minInterval - 0.5) {
          return
        }
        lastFrameTime = elapsed > minInterval * 2 ? now : now - (elapsed % minInterval)
      }
    }

    sceneManager.update()
    uiManager.update()
  }

  const onVisibilityChange = (): void => {
    if (document.hidden) {
      if (animationFrameId !== null) {
        cancelAnimationFrame(animationFrameId)
        animationFrameId = null
      }
    } else if (!isDisposed && isAnimating) {
      // Flush accumulated clock delta while the tab was hidden to prevent a time jump
      lastFrameTime = 0
      sceneManager.clock.getDelta()
      if (animationFrameId === null) {
        tick()
      }
    }
  }

  document.addEventListener('visibilitychange', onVisibilityChange)

  const stop = (): void => {
    isAnimating = false
    if (animationFrameId !== null) {
      cancelAnimationFrame(animationFrameId)
      animationFrameId = null
    }
  }

  const start = (): void => {
    if (isDisposed || isAnimating) {
      return
    }
    isAnimating = true
    lastFrameTime = 0
    sceneManager.clock.getDelta()
    if (animationFrameId === null) {
      tick()
    }
  }

  const dispose = (): void => {
    if (isDisposed) {
      return
    }
    isDisposed = true
    stop()
    document.removeEventListener('visibilitychange', onVisibilityChange)
  }

  return { start, stop, dispose }
}
