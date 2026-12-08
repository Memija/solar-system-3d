import { LoadingScreen } from './components/LoadingScreen'
import { SceneManager } from './components/Scene/SceneManager'
import { PREWARM_WORLD_TEXTURES } from './config/app-config'
import { i18n } from './i18n'
import {
  createObservatoryLoop,
  type ObservatoryLoopHandle,
} from './utils/rendering/observatory-loop'
import { isKnownAppRoute } from './utils/routing/route-utils'
import { TextureGenerator } from './utils/textures/texture-generator'
import { isDataSaverEnabled, isMobileTextureViewport } from './utils/textures/texture-noise'
import {
  acquireWebGLContext,
  attachMobileDeferredWarmup,
  mountClientNotFoundFallback,
  registerServiceWorker,
  showLocalizedBootFallback,
} from './utils/ui/boot-helpers'

import './style.scss'

const appContainerEl = document.getElementById('app')
if (!appContainerEl) {
  throw new Error('App container not found')
}
const appContainer: HTMLElement = appContainerEl

function bootObservatory(container: HTMLElement): void {
  // Kick off chunk fetch, static skybox/Earth texture fetches, and off-thread planet bitmap decoding
  // BEFORE `acquireWebGLContext()` blocks the main thread on GPU-process WebGL2 context creation.
  const hasWebGL2Api = typeof window.WebGL2RenderingContext !== 'undefined'
  const localePromise =
    i18n.currentLanguage !== 'en' ? i18n.preloadLocale(i18n.currentLanguage) : null
  const uiModulePromise = hasWebGL2Api ? import('./components/UIManager') : null
  uiModulePromise?.catch(() => {})

  let earlyPrewarmProgress: ((done: number, total: number) => void) | null = null
  let prewarmPromise: Promise<void> | null = null
  const isMobileBoot = isMobileTextureViewport()
  const isDataSaver = isDataSaverEnabled()
  const shouldPrewarmAllWorlds = !isMobileBoot && !isDataSaver

  if (hasWebGL2Api) {
    const baseUrl = import.meta.env.BASE_URL
    TextureGenerator.preloadStaticImageBitmap(`${baseUrl}textures/milky_way.webp`)
    TextureGenerator.preloadStaticImageBitmap(`${baseUrl}textures/earth_equirectangular.webp`)
    TextureGenerator.preloadStaticImageBitmap(`${baseUrl}textures/earth_roughness.webp`)
    TextureGenerator.preloadStaticImageBitmap(`${baseUrl}textures/earth_lights.webp`)
    if (shouldPrewarmAllWorlds) {
      prewarmPromise = TextureGenerator.prewarmTexturesAsync(
        [...PREWARM_WORLD_TEXTURES],
        (done, total) => earlyPrewarmProgress?.(done, total),
      )
      prewarmPromise.catch(() => {})
    }
  }

  let isDisposed = false
  let completionRafId: number | null = null
  let activeLoop: ObservatoryLoopHandle | null = null
  let activeLoadingScreen: LoadingScreen | null = null
  let activeSceneManager: SceneManager | null = null
  let activeUIManager: { update(): void; dispose(): void } | null = null
  let detachMobileWarmup: (() => void) | null = null

  function cleanup(): void {
    if (isDisposed) {
      return
    }
    isDisposed = true
    window.removeEventListener('pagehide', onPageHide)
    if (completionRafId !== null) {
      cancelAnimationFrame(completionRafId)
      completionRafId = null
    }
    detachMobileWarmup?.()
    detachMobileWarmup = null
    activeLoop?.dispose()
    activeLoop = null
    activeLoadingScreen?.dispose()
    activeLoadingScreen = null
    activeUIManager?.dispose()
    activeUIManager = null
    activeSceneManager?.dispose()
    activeSceneManager = null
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

  window.stopSimulation = () => activeLoop?.stop()
  window.startSimulation = () => activeLoop?.start()

  async function init(): Promise<void> {
    // Allow pre-painted loading screen to reach first paint before GPU-process WebGL2 context creation
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
    if (isDisposed) {
      return
    }

    const bootWebGL = acquireWebGLContext()
    if (!bootWebGL) {
      showLocalizedBootFallback(container, localePromise)
      console.warn('WebGL2 is not supported or hardware acceleration is disabled.')
      return
    }

    if (localePromise) {
      await localePromise
    }
    if (isDisposed) {
      return
    }

    const loadingScreen = new LoadingScreen()
    activeLoadingScreen = loadingScreen
    loadingScreen.setProgress(32, i18n.t('loading.surfaces'), i18n.t('loading.tagSynthesizing'))
    earlyPrewarmProgress = (done, total) => {
      const pct = 32 + Math.round((done / total) * 38)
      loadingScreen.setProgress(pct, i18n.t('loading.surfaces'), i18n.t('loading.tagSynthesizing'))
    }
    if (prewarmPromise) {
      await prewarmPromise
    } else if (shouldPrewarmAllWorlds) {
      await TextureGenerator.prewarmTexturesAsync([...PREWARM_WORLD_TEXTURES], earlyPrewarmProgress)
    }
    earlyPrewarmProgress = null
    if (isDisposed) {
      return
    }

    loadingScreen.setProgress(74, i18n.t('loading.ephemerides'), i18n.t('loading.tagCalibrating'))
    const sceneManager = new SceneManager(container, bootWebGL)
    activeSceneManager = sceneManager

    // Yield a macrotask so SceneManager construction doesn't merge with shader setup into one long task,
    // then overlap GPU shader compilation with CPU-bound UIManager initialization.
    loadingScreen.setProgress(82, i18n.t('loading.calibrating'), i18n.t('loading.tagCalibrating'))
    await new Promise<void>((resolve) => setTimeout(resolve, 0))
    if (isDisposed) {
      return
    }
    const compilePromise = sceneManager.precompileShaders()

    const { UIManager } = await (uiModulePromise ?? import('./components/UIManager'))
    if (isDisposed) {
      return
    }
    loadingScreen.setProgress(90, i18n.t('loading.controls'), i18n.t('loading.tagConfiguring'))
    const uiManager = new UIManager(sceneManager)
    activeUIManager = uiManager
    await compilePromise
    if (isDisposed) {
      return
    }

    uiManager.selectInitialBody('Earth')
    window.sceneManager = sceneManager
    window.uiManager = uiManager
    window.loadingScreen = loadingScreen

    activeLoop = createObservatoryLoop({ sceneManager, uiManager, isMobileBoot })
    activeLoop.start()

    completionRafId = requestAnimationFrame(() => {
      completionRafId = null
      if (isDisposed) {
        return
      }
      void loadingScreen.complete().then(() => {
        if (isDisposed) {
          return
        }
        document.getElementById('critical-loading-css')?.remove()
        if (!shouldPrewarmAllWorlds && !isDataSaver) {
          detachMobileWarmup = attachMobileDeferredWarmup(() => sceneManager.markRenderDirty())
        }
        registerServiceWorker()
      })
    })
  }

  init().catch((err: unknown) => {
    console.error('Observatory failed to initialize:', err)
    cleanup()
    showLocalizedBootFallback(container, localePromise)
  })
}

if (!isKnownAppRoute(window.location.pathname, import.meta.env.BASE_URL)) {
  const disposeNotFound = mountClientNotFoundFallback()
  if (import.meta.hot) {
    import.meta.hot.dispose(disposeNotFound)
  }
} else {
  bootObservatory(appContainer)
}
