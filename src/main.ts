import { LoadingScreen } from './components/LoadingScreen'
import { type BootWebGLContext, SceneManager } from './components/Scene/SceneManager'
import { PREWARM_WORLD_TEXTURES } from './config/app-config'
import { i18n } from './i18n'
import { isKnownAppRoute } from './utils/routing/route-utils'
import { TextureGenerator } from './utils/textures/texture-generator'
import { isDataSaverEnabled, isMobileTextureViewport } from './utils/textures/texture-noise'

import './style.scss'

const container = document.getElementById('app')
if (!container) {
  throw new Error('App container not found')
}

function mountClientNotFoundFallback(): void {
  window.loadingScreenInitialized = true
  document.getElementById('loading-screen')?.remove()
  document.getElementById('critical-loading-css')?.remove()
  void import('./components/NotFoundPage').then(({ NotFoundPage }) => {
    const page = new NotFoundPage()
    window.addEventListener('beforeunload', () => page.dispose())
    if (import.meta.hot) {
      import.meta.hot.dispose(() => page.dispose())
    }
  })
}

/**
 * Probe WebGL2 support (required by three.js r163+) and keep the resulting context so the
 * renderer can adopt it. Creating a throwaway probe context and then a second one for the
 * renderer costs hundreds of milliseconds of GPU-process initialisation on boot and leaves
 * an orphaned context alive until garbage collection.
 * Attributes mirror what SceneManager would otherwise request from THREE.WebGLRenderer.
 */
function acquireWebGLContext(): BootWebGLContext | null {
  try {
    if (typeof window.WebGL2RenderingContext === 'undefined') {
      return null
    }
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('webgl2', {
      alpha: false,
      depth: true,
      stencil: false,
      antialias: false, // MSAA is resolved inside the EffectComposer render target
      premultipliedAlpha: true,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
      failIfMajorPerformanceCaveat: false,
    })
    return context ? { canvas, context } : null
  } catch {
    return null
  }
}

function renderBootFallback(title: string, description: string): void {
  document.getElementById('loading-screen')?.remove()
  document.getElementById('critical-loading-css')?.remove()
  if (!container) {
    return
  }
  const wrapper = document.createElement('div')
  wrapper.className = 'boot-fallback'

  const card = document.createElement('div')
  card.className = 'boot-fallback-card'

  const heading = document.createElement('h1')
  heading.className = 'boot-fallback-title'
  heading.textContent = title

  const body = document.createElement('p')
  body.className = 'boot-fallback-desc'
  body.textContent = description

  card.append(heading, body)
  wrapper.appendChild(card)
  container.replaceChildren(wrapper)
}

function bootObservatory(): void {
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
        (done, total) => {
          earlyPrewarmProgress?.(done, total)
        },
      )
      prewarmPromise.catch(() => {})
    }
  }

  let animationFrameId: number | null = null
  let isAnimating = true
  let activeSceneManager: SceneManager | null = null
  let animate = (): void => {}

  async function init(): Promise<void> {
    // Allow the pre-painted loading screen to reach first paint before blocking on GPU-process WebGL2 context creation
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
    const bootWebGL = acquireWebGLContext()

    if (!bootWebGL) {
      window.loadingScreenInitialized = true
      if (localePromise) {
        void localePromise.then(() => {
          renderBootFallback(i18n.t('ui.webglUnavailableTitle'), i18n.t('ui.webglUnavailableDesc'))
        })
      }
      renderBootFallback(i18n.t('ui.webglUnavailableTitle'), i18n.t('ui.webglUnavailableDesc'))
      console.warn('WebGL2 is not supported or hardware acceleration is disabled.')
      return
    }

    if (localePromise) {
      await localePromise
    }

    const loadingScreen = new LoadingScreen()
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

    loadingScreen.setProgress(74, i18n.t('loading.ephemerides'), i18n.t('loading.tagCalibrating'))
    const sceneManager = new SceneManager(container as HTMLElement, bootWebGL)
    activeSceneManager = sceneManager

    // Yield a macrotask so SceneManager construction doesn't merge with shader setup into a single
    // long task, then overlap GPU background shader compilation (KHR_parallel_shader_compile) with
    // CPU-bound UIManager DOM initialization instead of stalling the main thread idle in `await`.
    loadingScreen.setProgress(82, i18n.t('loading.calibrating'), i18n.t('loading.tagCalibrating'))
    await new Promise<void>((resolve) => setTimeout(resolve, 0))
    const compilePromise = sceneManager.precompileShaders()

    const { UIManager } = await (uiModulePromise ?? import('./components/UIManager'))
    loadingScreen.setProgress(90, i18n.t('loading.controls'), i18n.t('loading.tagConfiguring'))
    const uiManager = new UIManager(sceneManager)
    await compilePromise

    // Select and frame Earth immediately on application start
    uiManager.selectInitialBody('Earth')

    // Expose for testing & console inspection
    window.sceneManager = sceneManager
    window.uiManager = uiManager
    window.loadingScreen = loadingScreen

    let lastFrameTime = 0
    animate = () => {
      if (!isAnimating || document.hidden) {
        animationFrameId = null
        return
      }
      animationFrameId = requestAnimationFrame(animate)
      const effectiveMaxFps = sceneManager.maxFps > 0 ? sceneManager.maxFps : isMobileBoot ? 60 : 0
      if (effectiveMaxFps > 0) {
        const now = performance.now()
        const minInterval = 1000 / effectiveMaxFps
        const elapsed = now - lastFrameTime
        if (elapsed < minInterval - 0.5) {
          return
        }
        lastFrameTime = now - (elapsed % minInterval)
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
      } else if (isAnimating) {
        // Flush accumulated clock delta while the tab was hidden to prevent a time jump
        sceneManager.clock.getDelta()
        if (animationFrameId === null) {
          animate()
        }
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)

    // Flush accumulated clock delta from shader precompilation and UI setup before starting the render loop
    sceneManager.clock.getDelta()
    animate()

    // Signal completion once the initial render cycle (synchronously executed by `animate()` above) paints.
    // On mobile (non-Data-Saver), keep initial boot lean (~1.1 MB) and warm only the 7 lightweight
    // major planet textures (~191 KB total) on the user's first interaction so zooming out shows
    // textured worlds without pulling ~2.4 MB of unseen moon/dwarf bump maps.
    let mobileWarmupAttached = false
    let onFirstMobileInteraction: (() => void) | null = null
    let mobileWarmupTimer: number | null = null
    const detachMobileWarmup = (): void => {
      if (mobileWarmupTimer !== null) {
        window.clearTimeout(mobileWarmupTimer)
        mobileWarmupTimer = null
      }
      if (!mobileWarmupAttached || !onFirstMobileInteraction) {
        return
      }
      mobileWarmupAttached = false
      window.removeEventListener('pointerdown', onFirstMobileInteraction)
      window.removeEventListener('wheel', onFirstMobileInteraction)
      window.removeEventListener('keydown', onFirstMobileInteraction)
      onFirstMobileInteraction = null
    }

    requestAnimationFrame(() => {
      void loadingScreen.complete().then(() => {
        document.getElementById('critical-loading-css')?.remove()
        if (!shouldPrewarmAllWorlds && !isDataSaver) {
          const warmMajorPlanets = (): void => {
            detachMobileWarmup()
            for (const worldName of PREWARM_WORLD_TEXTURES) {
              TextureGenerator.ensureDeferredLoaded(worldName, () => {
                sceneManager.markRenderDirty()
              })
            }
          }
          onFirstMobileInteraction = warmMajorPlanets
          mobileWarmupAttached = true
          window.addEventListener('pointerdown', warmMajorPlanets, {
            once: true,
            passive: true,
          })
          window.addEventListener('wheel', warmMajorPlanets, {
            once: true,
            passive: true,
          })
          window.addEventListener('keydown', warmMajorPlanets, { once: true })
          mobileWarmupTimer = window.setTimeout(warmMajorPlanets, 4500)
        }
      })
    })

    const cleanup = (): void => {
      detachMobileWarmup()
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.stopSimulation?.()
      loadingScreen.dispose()
      uiManager.dispose()
      sceneManager.dispose()
    }

    window.addEventListener('beforeunload', cleanup)

    if (import.meta.hot) {
      import.meta.hot.dispose(cleanup)
    }

    if (import.meta.env.PROD && 'serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {})
      })
    }
  }

  window.stopSimulation = () => {
    isAnimating = false
    if (animationFrameId !== null) {
      cancelAnimationFrame(animationFrameId)
      animationFrameId = null
    }
  }

  window.startSimulation = () => {
    if (!isAnimating) {
      isAnimating = true
      activeSceneManager?.clock?.getDelta?.()
      animate()
    }
  }

  init().catch((err: unknown) => {
    console.error('Observatory failed to initialize:', err)
    renderBootFallback(i18n.t('ui.webglUnavailableTitle'), i18n.t('ui.webglUnavailableDesc'))
  })
}

if (!isKnownAppRoute(window.location.pathname, import.meta.env.BASE_URL)) {
  mountClientNotFoundFallback()
} else {
  bootObservatory()
}
