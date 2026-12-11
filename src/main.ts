import { LoadingScreen } from './components/LoadingScreen'
import { SceneManager } from './components/Scene/SceneManager'
import { PREWARM_WORLD_TEXTURES } from './config/app-config'
import { i18n } from './i18n'
import {
  createObservatoryLoop,
  type ObservatoryLoopHandle,
} from './utils/rendering/observatory-loop'
import { isKnownAppRoute } from './utils/routing/route-utils'
import { isDataSaverEnabled, isMobileTextureViewport } from './utils/textures/texture-device'
import { TextureGenerator } from './utils/textures/texture-generator'
import {
  acquireWebGLContext,
  attachMobileDeferredWarmup,
  mountClientNotFoundFallback,
  registerServiceWorker,
  showLocalizedBootFallback,
} from './utils/ui/boot-helpers'

import './style.scss'

type UIManagerModule = typeof import('./components/UIManager')
type PrewarmProgressCallback = (done: number, total: number) => void

interface BootPreloads {
  readonly isMobileBoot: boolean
  readonly isDataSaver: boolean
  readonly shouldPrewarmAllWorlds: boolean
  readonly localePromise: Promise<void> | null
  readonly uiModulePromise: Promise<UIManagerModule> | null
  readonly prewarmPromise: Promise<void> | null
  setPrewarmProgress: (cb: PrewarmProgressCallback | null) => void
}

interface BootSession {
  readonly isDisposed: () => boolean
  completionRafId: number | null
  loop: ObservatoryLoopHandle | null
  loadingScreen: LoadingScreen | null
  sceneManager: SceneManager | null
  uiManager: { update(): void; dispose(): void } | null
  detachMobileWarmup: (() => void) | null
  cleanup: () => void
}

const STATIC_BOOT_TEXTURES = [
  'textures/milky_way.webp',
  'textures/earth_equirectangular.webp',
  'textures/earth_roughness.webp',
  'textures/earth_lights.webp',
] as const

const nextAnimationFrame = (): Promise<void> =>
  new Promise((resolve) => {
    requestAnimationFrame(() => resolve())
  })

const nextMacrotask = (): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, 0)
  })

/**
 * Kick off chunk fetch, static skybox/Earth texture fetches, and off-thread planet bitmap decoding
 * BEFORE `acquireWebGLContext()` blocks the main thread on GPU-process WebGL2 context creation.
 */
function startBootPreloads(): BootPreloads {
  const hasWebGL2Api = typeof window.WebGL2RenderingContext !== 'undefined'
  const isMobileBoot = isMobileTextureViewport()
  const isDataSaver = isDataSaverEnabled()
  const shouldPrewarmAllWorlds = !isMobileBoot && !isDataSaver

  const localePromise =
    i18n.currentLanguage !== 'en' ? i18n.preloadLocale(i18n.currentLanguage) : null
  const uiModulePromise = hasWebGL2Api ? import('./components/UIManager') : null
  uiModulePromise?.catch(() => {})

  let onPrewarmProgress: PrewarmProgressCallback | null = null
  let prewarmPromise: Promise<void> | null = null

  if (hasWebGL2Api) {
    const baseUrl = import.meta.env.BASE_URL
    for (const texturePath of STATIC_BOOT_TEXTURES) {
      TextureGenerator.preloadStaticImageBitmap(`${baseUrl}${texturePath}`)
    }
    if (shouldPrewarmAllWorlds) {
      prewarmPromise = TextureGenerator.prewarmTexturesAsync(
        [...PREWARM_WORLD_TEXTURES],
        (done, total) => onPrewarmProgress?.(done, total),
      )
      prewarmPromise.catch(() => {})
    }
  }

  return {
    isMobileBoot,
    isDataSaver,
    shouldPrewarmAllWorlds,
    localePromise,
    uiModulePromise,
    prewarmPromise,
    setPrewarmProgress: (cb) => {
      onPrewarmProgress = cb
    },
  }
}

function createBootSession(): BootSession {
  let disposed = false

  const session: BootSession = {
    isDisposed: () => disposed,
    completionRafId: null,
    loop: null,
    loadingScreen: null,
    sceneManager: null,
    uiManager: null,
    detachMobileWarmup: null,
    cleanup,
  }

  function cleanup(): void {
    if (disposed) {
      return
    }
    disposed = true
    window.removeEventListener('pagehide', onPageHide)
    if (session.completionRafId !== null) {
      cancelAnimationFrame(session.completionRafId)
      session.completionRafId = null
    }
    session.detachMobileWarmup?.()
    session.detachMobileWarmup = null
    session.loop?.dispose()
    session.loop = null
    session.loadingScreen?.dispose()
    session.loadingScreen = null
    session.uiManager?.dispose()
    session.uiManager = null
    session.sceneManager?.dispose()
    session.sceneManager = null
    delete window.sceneManager
    delete window.uiManager
    delete window.loadingScreen
  }

  function onPageHide(event: PageTransitionEvent): void {
    if (!event.persisted) {
      cleanup()
    }
  }

  window.addEventListener('pagehide', onPageHide)
  if (import.meta.hot) {
    import.meta.hot.dispose(cleanup)
  }

  window.stopSimulation = () => session.loop?.stop()
  window.startSimulation = () => session.loop?.start()

  return session
}

async function awaitWorldPrewarm(
  loadingScreen: LoadingScreen,
  preloads: BootPreloads,
): Promise<void> {
  const reportProgress: PrewarmProgressCallback = (done, total) => {
    const pct = 32 + Math.round((done / total) * 38)
    loadingScreen.setProgress(pct, i18n.t('loading.surfaces'), i18n.t('loading.tagSynthesizing'))
  }
  loadingScreen.setProgress(32, i18n.t('loading.surfaces'), i18n.t('loading.tagSynthesizing'))
  preloads.setPrewarmProgress(reportProgress)

  try {
    if (preloads.prewarmPromise) {
      await preloads.prewarmPromise
    } else if (preloads.shouldPrewarmAllWorlds) {
      await TextureGenerator.prewarmTexturesAsync([...PREWARM_WORLD_TEXTURES], reportProgress)
    }
  } finally {
    preloads.setPrewarmProgress(null)
  }
}

function scheduleBootCompletion(
  session: BootSession,
  loadingScreen: LoadingScreen,
  sceneManager: SceneManager,
  preloads: BootPreloads,
): void {
  session.completionRafId = requestAnimationFrame(() => {
    session.completionRafId = null
    if (session.isDisposed()) {
      return
    }
    void loadingScreen.complete().then(() => {
      if (session.isDisposed()) {
        return
      }
      document.getElementById('critical-loading-css')?.remove()
      if (!preloads.shouldPrewarmAllWorlds && !preloads.isDataSaver) {
        session.detachMobileWarmup = attachMobileDeferredWarmup(() =>
          sceneManager.markRenderDirty(),
        )
      }
      registerServiceWorker()
    })
  })
}

async function initializeObservatory(
  container: HTMLElement,
  preloads: BootPreloads,
  session: BootSession,
): Promise<void> {
  // Allow pre-painted loading screen to reach first paint before GPU-process WebGL2 context creation
  await nextAnimationFrame()
  if (session.isDisposed()) {
    return
  }

  const bootWebGL = acquireWebGLContext()
  if (!bootWebGL) {
    showLocalizedBootFallback(container, preloads.localePromise)
    console.warn('WebGL2 is not supported or hardware acceleration is disabled.')
    return
  }

  if (preloads.localePromise) {
    await preloads.localePromise
  }
  if (session.isDisposed()) {
    return
  }

  const loadingScreen = new LoadingScreen()
  session.loadingScreen = loadingScreen
  await awaitWorldPrewarm(loadingScreen, preloads)
  if (session.isDisposed()) {
    return
  }

  loadingScreen.setProgress(74, i18n.t('loading.ephemerides'), i18n.t('loading.tagCalibrating'))
  const sceneManager = new SceneManager(container, bootWebGL)
  session.sceneManager = sceneManager

  // Yield a macrotask so SceneManager construction doesn't merge with shader setup into one long task,
  // then overlap GPU shader compilation with CPU-bound UIManager initialization.
  loadingScreen.setProgress(82, i18n.t('loading.calibrating'), i18n.t('loading.tagCalibrating'))
  await nextMacrotask()
  if (session.isDisposed()) {
    return
  }
  const compilePromise = sceneManager.precompileShaders()

  const { UIManager } = await (preloads.uiModulePromise ?? import('./components/UIManager'))
  if (session.isDisposed()) {
    return
  }
  loadingScreen.setProgress(90, i18n.t('loading.controls'), i18n.t('loading.tagConfiguring'))
  const uiManager = new UIManager(sceneManager)
  session.uiManager = uiManager
  await compilePromise
  if (session.isDisposed()) {
    return
  }

  uiManager.selectInitialBody('Earth')
  window.sceneManager = sceneManager
  window.uiManager = uiManager
  window.loadingScreen = loadingScreen

  session.loop = createObservatoryLoop({
    sceneManager,
    uiManager,
    isMobileBoot: preloads.isMobileBoot,
  })
  session.loop.start()

  scheduleBootCompletion(session, loadingScreen, sceneManager, preloads)
}

function bootObservatory(container: HTMLElement): void {
  const preloads = startBootPreloads()
  const session = createBootSession()

  initializeObservatory(container, preloads, session).catch((err: unknown) => {
    console.error('Observatory failed to initialize:', err)
    session.cleanup()
    showLocalizedBootFallback(container, preloads.localePromise)
  })
}

const appContainer = document.getElementById('app')
if (!appContainer) {
  throw new Error('App container not found')
}

if (!isKnownAppRoute(window.location.pathname, import.meta.env.BASE_URL)) {
  const disposeNotFound = mountClientNotFoundFallback()
  if (import.meta.hot) {
    import.meta.hot.dispose(disposeNotFound)
  }
} else {
  bootObservatory(appContainer)
}
