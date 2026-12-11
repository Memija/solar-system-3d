import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  isKnownRoute: true,
  isMobile: false,
  isDataSaver: false,
  webglContext: { canvas: {} as HTMLCanvasElement, context: {} as WebGL2RenderingContext } as {
    canvas: HTMLCanvasElement
    context: WebGL2RenderingContext
  } | null,
  currentLanguage: 'en',
  preloadLocale: vi.fn<() => Promise<void>>(),
  preloadStaticImageBitmap: vi.fn(),
  prewarmTexturesAsync:
    vi.fn<
      (worlds: string[], onProgress?: (done: number, total: number) => void) => Promise<void>
    >(),
  mountClientNotFoundFallback: vi.fn<() => () => void>(),
  showLocalizedBootFallback: vi.fn(),
  registerServiceWorker: vi.fn(),
  attachMobileDeferredWarmup: vi.fn<(onLoaded: () => void) => () => void>(),
  detachMobileWarmup: vi.fn(),
  loadingSetProgress: vi.fn(),
  loadingComplete: vi.fn<() => Promise<void>>(),
  loadingDispose: vi.fn(),
  scenePrecompileShaders: vi.fn<() => Promise<void>>(),
  sceneMarkRenderDirty: vi.fn(),
  sceneDispose: vi.fn(),
  sceneConstruct: vi.fn(),
  uiSelectInitialBody: vi.fn(),
  uiUpdate: vi.fn(),
  uiDispose: vi.fn(),
  uiConstruct: vi.fn(),
  loopStart: vi.fn(),
  loopStop: vi.fn(),
  loopDispose: vi.fn(),
}))

vi.mock('./utils/routing/route-utils', () => ({
  isKnownAppRoute: vi.fn(() => state.isKnownRoute),
}))

vi.mock('./utils/textures/texture-device', () => ({
  isMobileTextureViewport: vi.fn(() => state.isMobile),
  isDataSaverEnabled: vi.fn(() => state.isDataSaver),
}))

vi.mock('./utils/textures/texture-generator', () => ({
  TextureGenerator: {
    preloadStaticImageBitmap: state.preloadStaticImageBitmap,
    prewarmTexturesAsync: state.prewarmTexturesAsync,
  },
}))

vi.mock('./i18n', () => ({
  i18n: {
    get currentLanguage() {
      return state.currentLanguage
    },
    preloadLocale: () => state.preloadLocale(),
    t: (key: string) => key,
  },
}))

vi.mock('./utils/ui/boot-helpers', () => ({
  acquireWebGLContext: vi.fn(() => state.webglContext),
  attachMobileDeferredWarmup: state.attachMobileDeferredWarmup,
  mountClientNotFoundFallback: state.mountClientNotFoundFallback,
  registerServiceWorker: state.registerServiceWorker,
  showLocalizedBootFallback: state.showLocalizedBootFallback,
}))

vi.mock('./utils/rendering/observatory-loop', () => ({
  createObservatoryLoop: vi.fn(() => ({
    start: state.loopStart,
    stop: state.loopStop,
    dispose: state.loopDispose,
  })),
}))

vi.mock('./components/LoadingScreen', () => ({
  LoadingScreen: class MockLoadingScreen {
    setProgress = state.loadingSetProgress
    complete = state.loadingComplete
    dispose = state.loadingDispose
  },
}))

vi.mock('./components/Scene/SceneManager', () => ({
  SceneManager: class MockSceneManager {
    maxFps = 0
    clock = { getDelta: () => 0.016 }
    constructor(...args: unknown[]) {
      state.sceneConstruct(...args)
    }
    precompileShaders = state.scenePrecompileShaders
    markRenderDirty = state.sceneMarkRenderDirty
    update = vi.fn()
    dispose = state.sceneDispose
  },
}))

vi.mock('./components/UIManager', () => ({
  UIManager: class MockUIManager {
    constructor(...args: unknown[]) {
      state.uiConstruct(...args)
    }
    selectInitialBody = state.uiSelectInitialBody
    update = state.uiUpdate
    dispose = state.uiDispose
  },
}))

function dispatchPageHide(persisted: boolean): void {
  const event = new Event('pagehide')
  Object.defineProperty(event, 'persisted', { value: persisted })
  window.dispatchEvent(event)
}

describe('main entry point', () => {
  const originalWebGL2 = window.WebGL2RenderingContext

  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()

    state.isKnownRoute = true
    state.isMobile = false
    state.isDataSaver = false
    state.currentLanguage = 'en'
    state.webglContext = {
      canvas: document.createElement('canvas'),
      context: {} as WebGL2RenderingContext,
    }
    state.preloadLocale.mockResolvedValue(undefined)
    state.prewarmTexturesAsync.mockImplementation(async (_worlds, onProgress) => {
      onProgress?.(2, 4)
    })
    state.mountClientNotFoundFallback.mockReturnValue(vi.fn())
    state.attachMobileDeferredWarmup.mockReturnValue(state.detachMobileWarmup)
    state.loadingComplete.mockResolvedValue(undefined)
    state.scenePrecompileShaders.mockResolvedValue(undefined)
    state.sceneConstruct.mockImplementation(() => {})
    state.uiConstruct.mockImplementation(() => {})

    document.head.innerHTML = '<style id="critical-loading-css"></style>'
    document.body.innerHTML = '<main id="app"></main>'

    Object.defineProperty(window, 'WebGL2RenderingContext', {
      value: function WebGL2RenderingContext() {},
      configurable: true,
    })

    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) =>
      window.setTimeout(() => cb(performance.now()), 0),
    )
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
      window.clearTimeout(id)
    })
  })

  afterEach(() => {
    dispatchPageHide(false)
    vi.restoreAllMocks()
    Object.defineProperty(window, 'WebGL2RenderingContext', {
      value: originalWebGL2,
      configurable: true,
    })
    delete window.sceneManager
    delete window.uiManager
    delete window.loadingScreen
    delete window.stopSimulation
    delete window.startSimulation
    document.head.innerHTML = ''
    document.body.innerHTML = ''
  })

  it('throws when #app container is missing from the DOM', async () => {
    document.body.innerHTML = ''

    await expect(import('./main')).rejects.toThrow('App container not found')
  })

  it('mounts the client 404 fallback on unknown routes without booting WebGL', async () => {
    state.isKnownRoute = false

    await import('./main')

    expect(state.mountClientNotFoundFallback).toHaveBeenCalledTimes(1)
    expect(state.sceneConstruct).not.toHaveBeenCalled()
    expect(state.preloadStaticImageBitmap).not.toHaveBeenCalled()
  })

  it('renders localized fallback and skips scene creation when WebGL2 is unavailable', async () => {
    state.currentLanguage = 'de'
    state.webglContext = null
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

    await import('./main')

    await vi.waitFor(() => {
      expect(state.showLocalizedBootFallback).toHaveBeenCalledTimes(1)
    })

    expect(state.preloadLocale).toHaveBeenCalledTimes(1)
    expect(warnSpy).toHaveBeenCalledWith(
      'WebGL2 is not supported or hardware acceleration is disabled.',
    )
    expect(state.sceneConstruct).not.toHaveBeenCalled()
    expect(state.uiConstruct).not.toHaveBeenCalled()
  })

  it('runs desktop boot sequence, exposes controls, and tears down cleanly on non-persisted pagehide', async () => {
    state.currentLanguage = 'bs'
    state.prewarmTexturesAsync.mockImplementation(
      (_worlds, onProgress) =>
        new Promise<void>((resolve) => {
          window.setTimeout(() => {
            onProgress?.(2, 4)
            resolve()
          }, 5)
        }),
    )

    await import('./main')

    await vi.waitFor(() => {
      expect(state.registerServiceWorker).toHaveBeenCalledTimes(1)
    })

    expect(state.preloadLocale).toHaveBeenCalledTimes(1)
    expect(state.preloadStaticImageBitmap).toHaveBeenCalledTimes(4)
    expect(state.prewarmTexturesAsync).toHaveBeenCalledTimes(1)
    expect(state.loadingSetProgress).toHaveBeenCalledWith(
      51,
      'loading.surfaces',
      'loading.tagSynthesizing',
    )
    expect(state.sceneConstruct).toHaveBeenCalledTimes(1)
    expect(state.scenePrecompileShaders).toHaveBeenCalledTimes(1)
    expect(state.uiConstruct).toHaveBeenCalledTimes(1)
    expect(state.uiSelectInitialBody).toHaveBeenCalledWith('Earth')
    expect(state.loopStart).toHaveBeenCalledTimes(1)
    expect(document.getElementById('critical-loading-css')).toBeNull()
    expect(state.attachMobileDeferredWarmup).not.toHaveBeenCalled()

    expect(window.sceneManager).toBeDefined()
    expect(window.uiManager).toBeDefined()
    expect(window.loadingScreen).toBeDefined()

    window.stopSimulation?.()
    window.startSimulation?.()
    expect(state.loopStop).toHaveBeenCalledTimes(1)
    expect(state.loopStart).toHaveBeenCalledTimes(2)

    // Persisted bfcache pagehide keeps everything intact
    dispatchPageHide(true)
    expect(state.sceneDispose).not.toHaveBeenCalled()

    // Non-persisted pagehide disposes once and clears window references
    dispatchPageHide(false)
    dispatchPageHide(false)
    expect(state.loopDispose).toHaveBeenCalledTimes(1)
    expect(state.loadingDispose).toHaveBeenCalledTimes(1)
    expect(state.uiDispose).toHaveBeenCalledTimes(1)
    expect(state.sceneDispose).toHaveBeenCalledTimes(1)
    expect(window.sceneManager).toBeUndefined()
    expect(window.uiManager).toBeUndefined()
    expect(window.loadingScreen).toBeUndefined()
  })

  it('defers world texture prewarming on mobile until post-boot interaction and detaches on cleanup', async () => {
    state.isMobile = true
    state.isDataSaver = false

    await import('./main')

    await vi.waitFor(() => {
      expect(state.attachMobileDeferredWarmup).toHaveBeenCalledTimes(1)
    })

    expect(state.prewarmTexturesAsync).not.toHaveBeenCalled()

    const onWorldLoaded = state.attachMobileDeferredWarmup.mock.calls[0][0]
    onWorldLoaded()
    expect(state.sceneMarkRenderDirty).toHaveBeenCalledTimes(1)

    dispatchPageHide(false)
    expect(state.detachMobileWarmup).toHaveBeenCalledTimes(1)
  })

  it('cleans up partial resources and shows localized fallback if initialization throws', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    state.sceneConstruct.mockImplementation(() => {
      throw new Error('Shader compilation crash')
    })

    await import('./main')

    await vi.waitFor(() => {
      expect(state.showLocalizedBootFallback).toHaveBeenCalledTimes(1)
    })

    expect(errorSpy).toHaveBeenCalledWith('Observatory failed to initialize:', expect.any(Error))
    expect(state.loadingDispose).toHaveBeenCalledTimes(1)
    expect(state.uiConstruct).not.toHaveBeenCalled()
  })

  it('aborts async initialization cleanly if pagehide occurs before first animation frame', async () => {
    const rafCallbacks: FrameRequestCallback[] = []
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCallbacks.push(cb)
      return rafCallbacks.length
    })

    await import('./main')
    dispatchPageHide(false)
    rafCallbacks.forEach((cb) => cb(16))
    await Promise.resolve()
    await Promise.resolve()

    expect(state.sceneConstruct).not.toHaveBeenCalled()
    expect(state.showLocalizedBootFallback).not.toHaveBeenCalled()
  })
})
