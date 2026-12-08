import type { BootWebGLContext } from '../../components/Scene/SceneManager'
import { PREWARM_WORLD_TEXTURES } from '../../config/app-config'
import { i18n } from '../../i18n'
import { TextureGenerator } from '../textures/texture-generator'

/**
 * Probe WebGL2 support (required by three.js r163+) and keep the resulting context so the
 * renderer can adopt it. Creating a throwaway probe context and then a second one for the
 * renderer costs hundreds of milliseconds of GPU-process initialisation on boot and leaves
 * an orphaned context alive until garbage collection.
 * Attributes mirror what SceneManager would otherwise request from THREE.WebGLRenderer.
 */
export function acquireWebGLContext(): BootWebGLContext | null {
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

export function renderBootFallback(
  container: HTMLElement,
  title: string,
  description: string,
): void {
  document.getElementById('loading-screen')?.remove()
  document.getElementById('critical-loading-css')?.remove()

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

export function showLocalizedBootFallback(
  container: HTMLElement,
  localePromise: Promise<void> | null,
): void {
  window.loadingScreenInitialized = true
  const render = (): void => {
    renderBootFallback(
      container,
      i18n.t('ui.webglUnavailableTitle'),
      i18n.t('ui.webglUnavailableDesc'),
    )
  }
  render()
  if (localePromise) {
    void localePromise.then(render).catch(() => {})
  }
}

export function registerServiceWorker(
  baseUrl: string = import.meta.env.BASE_URL,
  isProd: boolean = import.meta.env.PROD,
): void {
  if (!isProd || !('serviceWorker' in navigator)) {
    return
  }
  const register = (): void => {
    navigator.serviceWorker.register(`${baseUrl}sw.js`).catch((err: unknown) => {
      console.debug('[ServiceWorker] Registration skipped:', err)
    })
  }
  if (document.readyState === 'complete') {
    register()
  } else {
    window.addEventListener('load', register, { once: true })
  }
}

/**
 * On mobile (non-Data-Saver), keep initial boot lean (~1.1 MB) and warm only the 7 lightweight
 * major planet textures (~191 KB total) on the user's first interaction so zooming out shows
 * textured worlds without pulling ~2.4 MB of unseen moon/dwarf bump maps.
 */
export function attachMobileDeferredWarmup(onWorldLoaded: () => void): () => void {
  let attached = true
  let timerId: number | null = null

  const detach = (): void => {
    if (timerId !== null) {
      window.clearTimeout(timerId)
      timerId = null
    }
    if (!attached) {
      return
    }
    attached = false
    window.removeEventListener('pointerdown', warmMajorPlanets)
    window.removeEventListener('wheel', warmMajorPlanets)
    window.removeEventListener('keydown', warmMajorPlanets)
  }

  const warmMajorPlanets = (): void => {
    detach()
    for (const worldName of PREWARM_WORLD_TEXTURES) {
      TextureGenerator.ensureDeferredLoaded(worldName, onWorldLoaded)
    }
  }

  window.addEventListener('pointerdown', warmMajorPlanets, { once: true, passive: true })
  window.addEventListener('wheel', warmMajorPlanets, { once: true, passive: true })
  window.addEventListener('keydown', warmMajorPlanets, { once: true })
  timerId = window.setTimeout(warmMajorPlanets, 4500)

  return detach
}

export function mountClientNotFoundFallback(): () => void {
  window.loadingScreenInitialized = true
  document.getElementById('loading-screen')?.remove()
  document.getElementById('critical-loading-css')?.remove()

  let isDisposed = false
  let activeCleanup: (() => void) | null = null

  const dispose = (): void => {
    isDisposed = true
    activeCleanup?.()
    activeCleanup = null
  }

  void import('../../components/NotFoundPage')
    .then(({ NotFoundPage }) => {
      if (isDisposed) {
        return
      }
      const page = new NotFoundPage()
      const cleanup = (): void => {
        window.removeEventListener('pagehide', onPageHide)
        page.dispose()
      }
      const onPageHide = (event: PageTransitionEvent): void => {
        if (event.persisted) {
          return
        }
        cleanup()
      }
      activeCleanup = cleanup
      window.addEventListener('pagehide', onPageHide)
    })
    .catch((err: unknown) => {
      console.error('Failed to mount 404 fallback page:', err)
    })

  return dispose
}
