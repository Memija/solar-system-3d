import * as THREE from 'three'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '../../i18n'
import { LoadingScreen } from './LoadingScreen'

describe('LoadingScreen', () => {
  let container: HTMLElement

  beforeEach(() => {
    vi.useFakeTimers()
    i18n.setLanguage('en')
    document.body.innerHTML = ''
    container = document.createElement('div')
    container.id = 'loading-screen'
    container.className = 'loading-screen'
    container.innerHTML = `
            <div class="loading-content">
                <div class="loading-badge"><span class="status-live-dot"></span><span>Observatory Boot</span></div>
                <div class="loading-orrery"><div class="loading-sun"></div></div>
                <h1 class="loading-title">SOLAR SYSTEM</h1>
                <div class="loading-progress-wrapper">
                    <div class="loading-status-text">INITIALIZING...</div>
                    <div class="loading-progress-bar-container">
                        <div class="loading-progress-bar" style="width: 0%;"></div>
                    </div>
                    <div class="loading-telemetry-row">
                        <span class="loading-percentage">0%</span>
                        <span class="loading-subsystems">STANDBY</span>
                    </div>
                </div>
            </div>
        `
    document.body.appendChild(container)
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => {
    i18n.setLanguage('en')
    vi.restoreAllMocks()
    vi.clearAllTimers()
    vi.useRealTimers()
    document.body.innerHTML = ''
  })

  it('should initialize and attach to existing DOM element', () => {
    const loadingScreen = new LoadingScreen({ minDisplayDuration: 100 })
    expect(loadingScreen.getElement()).toBe(container)
    expect(loadingScreen.isFinished()).toBe(false)
    loadingScreen.dispose()
  })

  it('should create default DOM element if not already present', () => {
    document.body.innerHTML = ''
    const loadingScreen = new LoadingScreen({ minDisplayDuration: 100 })
    const element = loadingScreen.getElement()
    expect(element).toBeDefined()
    expect(document.getElementById('loading-screen')).toBe(element)
    expect(element.querySelector('.loading-title')?.textContent).toBe('Solar System')
    loadingScreen.dispose()
  })

  it('should set progress, status text, and subsystems text', () => {
    const loadingScreen = new LoadingScreen({ minDisplayDuration: 100 })
    loadingScreen.setProgress(60, 'Synthesizing textures...', 'Systems: 3/5')

    const statusLabel = container.querySelector('.loading-status-text')
    const subsystemsLabel = container.querySelector('.loading-subsystems')

    expect(statusLabel?.textContent).toBe('Synthesizing textures...')
    expect(subsystemsLabel?.textContent).toBe('Systems: 3/5')

    // Advance RAF loop to interpolate progress
    vi.advanceTimersByTime(500)

    const percentageLabel = container.querySelector('.loading-percentage')
    expect(percentageLabel?.textContent).toBe('60%')
    const progressBar = container.querySelector('.loading-progress-bar') as HTMLElement
    expect(progressBar.style.width).toBe('60%')

    loadingScreen.dispose()
  })

  it('should update status class on setStatus with isComplete', () => {
    const loadingScreen = new LoadingScreen({ minDisplayDuration: 100 })
    loadingScreen.setStatus('Online', true)

    const statusLabel = container.querySelector('.loading-status-text')
    expect(statusLabel?.textContent).toBe('Online')
    expect(statusLabel?.classList.contains('status-complete')).toBe(true)

    loadingScreen.setStatus('Offline', false)
    expect(statusLabel?.classList.contains('status-complete')).toBe(false)

    loadingScreen.dispose()
  })

  it('should hook into THREE.DefaultLoadingManager events', () => {
    const loadingScreen = new LoadingScreen({ minDisplayDuration: 100 })

    // Trigger onStart
    THREE.DefaultLoadingManager.onStart?.('milky_way.jpg', 0, 5)
    const statusLabel = container.querySelector('.loading-status-text')
    expect(statusLabel?.textContent).toBe('Acquiring high-res astrophotography...')

    // Trigger onProgress
    THREE.DefaultLoadingManager.onProgress?.('milky_way.jpg', 3, 5)
    expect(statusLabel?.textContent).toBe('Streaming deep space textures...')
    const subsystemsLabel = container.querySelector('.loading-subsystems')
    expect(subsystemsLabel?.textContent).toBe('Assets: 3/5')

    // Trigger onLoad
    THREE.DefaultLoadingManager.onLoad?.()
    expect(statusLabel?.textContent).toBe('Synchronizing celestial orbits...')
    expect(subsystemsLabel?.textContent).toBe('Assets loaded')

    // Trigger onError without breaking
    expect(() => {
      THREE.DefaultLoadingManager.onError?.('missing_texture.png')
    }).not.toThrow()

    loadingScreen.dispose()
  })

  it('should complete and transition smoothly to completion', async () => {
    const loadingScreen = new LoadingScreen({ minDisplayDuration: 200 })

    const completePromise = loadingScreen.complete()
    expect(loadingScreen.isFinished()).toBe(true)

    // Advance past interpolation, minimum duration, and transition delays
    await vi.advanceTimersByTimeAsync(700)
    expect(container.classList.contains('is-complete')).toBe(true)

    await vi.advanceTimersByTimeAsync(800)
    await completePromise

    expect(container.classList.contains('is-hidden') || !document.body.contains(container)).toBe(
      true,
    )
  })

  it('should cleanly dispose without errors', () => {
    const loadingScreen = new LoadingScreen({ minDisplayDuration: 100 })
    expect(() => loadingScreen.dispose()).not.toThrow()
    expect(document.getElementById('loading-screen')).toBeNull()
  })

  it('should localize loading screen labels upon initialization and language switch', () => {
    i18n.setLanguage('bs')
    const loadingScreen = new LoadingScreen({ minDisplayDuration: 100 })

    const badgeLabel = container.querySelector('.loading-badge span:last-child')
    const statusLabel = container.querySelector('.loading-status-text')
    const subsystemsLabel = container.querySelector('.loading-subsystems')

    expect(badgeLabel?.textContent).toBe('Pokretanje opservatorije')
    expect(statusLabel?.textContent).toBe('Inicijalizacija jezgra opservatorije...')
    expect(subsystemsLabel?.textContent).toBe('Pripravnost')

    // Dynamically switch language
    i18n.setLanguage('de')
    expect(badgeLabel?.textContent).toBe('Observatorium-Start')
    expect(statusLabel?.textContent).toBe('Initialisierung des Observatorium-Kerns...')
    expect(subsystemsLabel?.textContent).toBe('Standby')

    loadingScreen.dispose()
  })

  it('should show localized assets text and ready/online states', async () => {
    i18n.setLanguage('bs')
    const loadingScreen = new LoadingScreen({ minDisplayDuration: 50 })

    THREE.DefaultLoadingManager.onProgress?.('texture.jpg', 2, 4)
    const subsystemsLabel = container.querySelector('.loading-subsystems')
    expect(subsystemsLabel?.textContent).toBe('Resursi: 2/4')

    const completePromise = loadingScreen.complete()
    await vi.advanceTimersByTimeAsync(300)
    expect(subsystemsLabel?.textContent).toBe('Aktivno')
    const statusLabel = container.querySelector('.loading-status-text')
    expect(statusLabel?.textContent).toBe('Sistemi operativni • Opservatorija spremna')

    await vi.advanceTimersByTimeAsync(800)
    await completePromise
  })

  it('hydrates pre-paint progress bar width clamped to 100% and exposes progress accessors', () => {
    const bar = container.querySelector<HTMLElement>('.loading-progress-bar')!
    bar.style.width = '35%'
    const screen = new LoadingScreen({ minDisplayDuration: 100 })
    expect(screen.getProgress()).toBe(35)
    expect(screen.getAssetProgress()).toEqual({ loaded: 0, total: 0 })

    // NaN target is ignored cleanly
    screen.setProgress(Number.NaN)
    expect(screen.getProgress()).toBe(35)
    screen.dispose()

    // Over-100 pre-paint width clamps to 100
    document.body.appendChild(container)
    bar.style.width = '150%'
    const clampedScreen = new LoadingScreen({ minDisplayDuration: 100 })
    expect(clampedScreen.getProgress()).toBe(100)
    clampedScreen.dispose()
  })

  it('chains and restores THREE.DefaultLoadingManager callbacks on dispose', () => {
    const prevStart = vi.fn()
    const prevProgress = vi.fn()
    const prevLoad = vi.fn()
    const prevError = vi.fn()

    const manager = THREE.DefaultLoadingManager
    const savedStart = manager.onStart
    const savedProgress = manager.onProgress
    const savedLoad = manager.onLoad
    const savedError = manager.onError

    manager.onStart = prevStart
    manager.onProgress = prevProgress
    manager.onLoad = prevLoad
    manager.onError = prevError

    try {
      const screen = new LoadingScreen({ minDisplayDuration: 100 })
      const hookedStart = manager.onStart!
      const hookedProgress = manager.onProgress!
      const hookedLoad = manager.onLoad!
      const hookedError = manager.onError!

      // Zero itemsTotal and full ratio trigger calibrating status
      hookedStart('a.png', 0, 2)
      hookedProgress('a.png', 0, 0)
      expect(container.querySelector('.loading-status-text')?.textContent).toBe(
        i18n.t('loading.calibrating'),
      )
      expect(screen.getAssetProgress()).toEqual({ loaded: 0, total: 0 })
      hookedLoad()
      hookedError('bad.png')
      expect(prevStart).toHaveBeenCalledTimes(1)
      expect(prevProgress).toHaveBeenCalledTimes(1)
      expect(prevLoad).toHaveBeenCalledTimes(1)
      expect(prevError).toHaveBeenCalledTimes(1)

      // Dispose restores previous callbacks and leaves detached wrappers inert
      screen.dispose()
      expect(manager.onStart).toBe(prevStart)
      expect(manager.onProgress).toBe(prevProgress)
      expect(manager.onLoad).toBe(prevLoad)
      expect(manager.onError).toBe(prevError)

      hookedStart('b.png', 1, 2)
      hookedProgress('b.png', 1, 2)
      hookedLoad()
      hookedError('bad2.png')
      expect(screen.getAssetProgress()).toEqual({ loaded: 0, total: 0 })
    } finally {
      manager.onStart = savedStart
      manager.onProgress = savedProgress
      manager.onLoad = savedLoad
      manager.onError = savedError
    }
  })

  it('forces completion on safety timeout, snaps when elapsed >= minDisplayDuration, and updates completed translations', async () => {
    const screen = new LoadingScreen({ minDisplayDuration: 50, safetyTimeoutDuration: 120 })

    // Advance past safety timeout (also >= minDisplayDuration -> fast-path snap to 100)
    await vi.advanceTimersByTimeAsync(120)
    expect(screen.isFinished()).toBe(true)
    expect(screen.getProgress()).toBe(100)

    // Calling complete() again is idempotent
    await screen.complete()

    // Language switch during completed fadeout updates ready/online labels
    i18n.setLanguage('de')
    expect(container.querySelector('.loading-status-text')?.textContent).toBe(
      i18n.t('loading.ready'),
    )
    expect(container.querySelector('.loading-subsystems')?.textContent).toBe(
      i18n.t('loading.online'),
    )

    await vi.advanceTimersByTimeAsync(400)
    expect(document.getElementById('loading-screen')).toBeNull()
  })

  it('cancels pending completion RAF/timers and resolves cleanly when disposed mid-complete', async () => {
    // 1. Disposed while waiting on interpolation RAF
    const screen1 = new LoadingScreen({ minDisplayDuration: 400 })
    const p1 = screen1.complete()
    screen1.dispose()
    screen1.dispose()
    await p1
    expect(container.classList.contains('is-complete')).toBe(false)

    // Post-dispose mutations are no-ops
    screen1.setProgress(80, 'Ignored', 'Ignored')
    screen1.setStatus('Ignored', true)
    screen1.applyTranslations()
    await screen1.complete()

    // 2. Disposed while waiting on fadeout timeout
    document.body.appendChild(container)
    const screen2 = new LoadingScreen({ minDisplayDuration: 0 })
    const p2 = screen2.complete()
    await vi.advanceTimersByTimeAsync(10)
    expect(container.classList.contains('is-complete')).toBe(true)
    screen2.dispose()
    await p2
    expect(container.classList.contains('is-hidden')).toBe(false)
  })
})
