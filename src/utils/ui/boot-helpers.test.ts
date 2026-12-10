import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { PREWARM_WORLD_TEXTURES } from '../../config/app-config'
import { TextureGenerator } from '../textures/texture-generator'
import {
  acquireWebGLContext,
  attachMobileDeferredWarmup,
  mountClientNotFoundFallback,
  registerServiceWorker,
  renderBootFallback,
  showLocalizedBootFallback,
} from './boot-helpers'

describe('boot-helpers', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    document.head.innerHTML = ''
    delete window.loadingScreenInitialized
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
    document.body.innerHTML = ''
    document.head.innerHTML = ''
    delete window.loadingScreenInitialized
  })

  describe('acquireWebGLContext', () => {
    it('returns null when WebGL2RenderingContext is unavailable', () => {
      const original = window.WebGL2RenderingContext
      Object.defineProperty(window, 'WebGL2RenderingContext', {
        value: undefined,
        configurable: true,
      })

      expect(acquireWebGLContext()).toBeNull()

      Object.defineProperty(window, 'WebGL2RenderingContext', {
        value: original,
        configurable: true,
      })
    })

    it('returns canvas and context when webgl2 context creation succeeds', () => {
      const fakeCtx = {} as WebGL2RenderingContext
      const original = window.WebGL2RenderingContext
      Object.defineProperty(window, 'WebGL2RenderingContext', {
        value: function WebGL2RenderingContext() {},
        configurable: true,
      })
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(fakeCtx as never)

      const result = acquireWebGLContext()
      expect(result).not.toBeNull()
      expect(result?.context).toBe(fakeCtx)
      expect(result?.canvas).toBeInstanceOf(HTMLCanvasElement)

      Object.defineProperty(window, 'WebGL2RenderingContext', {
        value: original,
        configurable: true,
      })
    })

    it('returns null gracefully when getContext throws', () => {
      const original = window.WebGL2RenderingContext
      Object.defineProperty(window, 'WebGL2RenderingContext', {
        value: function WebGL2RenderingContext() {},
        configurable: true,
      })
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => {
        throw new Error('GPU unavailable')
      })

      expect(acquireWebGLContext()).toBeNull()

      Object.defineProperty(window, 'WebGL2RenderingContext', {
        value: original,
        configurable: true,
      })
    })
  })

  describe('renderBootFallback & showLocalizedBootFallback', () => {
    it('removes loading screen/CSS and renders fallback card safely via textContent', () => {
      document.head.innerHTML = '<style id="critical-loading-css"></style>'
      document.body.innerHTML = '<div id="loading-screen"></div><main id="app"></main>'
      const container = document.getElementById('app')!

      renderBootFallback(container, '<b>No WebGL</b>', 'Enable hardware acceleration.')

      expect(document.getElementById('loading-screen')).toBeNull()
      expect(document.getElementById('critical-loading-css')).toBeNull()
      expect(container.querySelector('.boot-fallback-title')?.textContent).toBe('<b>No WebGL</b>')
      expect(container.querySelector('.boot-fallback-title b')).toBeNull()
      expect(container.querySelector('.boot-fallback-desc')?.textContent).toBe(
        'Enable hardware acceleration.',
      )
    })

    it('marks loadingScreenInitialized and re-renders after localePromise resolves', async () => {
      const container = document.createElement('div')
      document.body.appendChild(container)
      let resolveLocale!: () => void
      const localePromise = new Promise<void>((resolve) => {
        resolveLocale = resolve
      })

      showLocalizedBootFallback(container, localePromise)
      expect(window.loadingScreenInitialized).toBe(true)
      expect(container.querySelector('.boot-fallback-card')).not.toBeNull()

      resolveLocale()
      await localePromise
      await Promise.resolve()

      expect(container.querySelector('.boot-fallback-card')).not.toBeNull()
    })
  })

  describe('registerServiceWorker', () => {
    it('skips registration when not in production mode', () => {
      const registerMock = vi.fn().mockResolvedValue({})
      Object.defineProperty(navigator, 'serviceWorker', {
        value: { register: registerMock },
        configurable: true,
      })

      registerServiceWorker('/solar-system-3d/', false)
      expect(registerMock).not.toHaveBeenCalled()
    })

    it('registers immediately when document.readyState is complete', async () => {
      const registerMock = vi.fn().mockResolvedValue({})
      Object.defineProperty(navigator, 'serviceWorker', {
        value: { register: registerMock },
        configurable: true,
      })
      Object.defineProperty(document, 'readyState', {
        value: 'complete',
        configurable: true,
      })

      registerServiceWorker('/solar-system-3d/', true)
      expect(registerMock).toHaveBeenCalledWith('/solar-system-3d/sw.js')
    })

    it('defers registration to window load when document is still loading and logs rejected errors', async () => {
      const debugSpy = vi.spyOn(console, 'debug').mockImplementation(() => {})
      const registerMock = vi.fn().mockRejectedValue(new Error('SecurityError'))
      Object.defineProperty(navigator, 'serviceWorker', {
        value: { register: registerMock },
        configurable: true,
      })
      Object.defineProperty(document, 'readyState', {
        value: 'loading',
        configurable: true,
      })

      registerServiceWorker('/solar-system-3d/', true)
      expect(registerMock).not.toHaveBeenCalled()

      window.dispatchEvent(new Event('load'))
      await Promise.resolve()
      await Promise.resolve()

      expect(registerMock).toHaveBeenCalledWith('/solar-system-3d/sw.js')
      expect(debugSpy).toHaveBeenCalledTimes(1)
    })
  })

  describe('attachMobileDeferredWarmup', () => {
    it('warms major planets on first interaction and only triggers once', () => {
      vi.useFakeTimers()
      const spy = vi.spyOn(TextureGenerator, 'ensureDeferredLoaded').mockImplementation(() => {})
      const onLoaded = vi.fn()

      attachMobileDeferredWarmup(onLoaded)
      window.dispatchEvent(new Event('pointerdown'))
      window.dispatchEvent(new Event('keydown'))
      vi.advanceTimersByTime(5000)

      expect(spy).toHaveBeenCalledTimes(PREWARM_WORLD_TEXTURES.length)
      expect(spy).toHaveBeenCalledWith(PREWARM_WORLD_TEXTURES[0], onLoaded)
    })

    it('warms major planets after 4500ms timeout if no interaction occurs', () => {
      vi.useFakeTimers()
      const spy = vi.spyOn(TextureGenerator, 'ensureDeferredLoaded').mockImplementation(() => {})

      attachMobileDeferredWarmup(vi.fn())
      vi.advanceTimersByTime(4500)

      expect(spy).toHaveBeenCalledTimes(PREWARM_WORLD_TEXTURES.length)
    })

    it('cancels timeout and listeners when detached before firing', () => {
      vi.useFakeTimers()
      const spy = vi.spyOn(TextureGenerator, 'ensureDeferredLoaded').mockImplementation(() => {})

      const detach = attachMobileDeferredWarmup(vi.fn())
      detach()
      detach()
      window.dispatchEvent(new Event('pointerdown'))
      vi.advanceTimersByTime(5000)

      expect(spy).not.toHaveBeenCalled()
    })
  })

  describe('mountClientNotFoundFallback', () => {
    it('removes loading artifacts and cleans up dynamically mounted 404 page on dispose', async () => {
      document.head.innerHTML = '<style id="critical-loading-css"></style>'
      document.body.innerHTML = '<div id="loading-screen"></div>'

      const dispose = mountClientNotFoundFallback()

      expect(window.loadingScreenInitialized).toBe(true)
      expect(document.getElementById('loading-screen')).toBeNull()
      expect(document.getElementById('critical-loading-css')).toBeNull()

      await vi.waitFor(() => {
        expect(document.getElementById('not-found-page')).not.toBeNull()
      })

      dispose()
      expect(document.getElementById('not-found-page')).toBeNull()
    })

    it('skips mounting NotFoundPage if disposed before the dynamic import resolves', async () => {
      const dispose = mountClientNotFoundFallback()
      dispose()

      await new Promise((resolve) => setTimeout(resolve, 25))
      expect(document.getElementById('not-found-page')).toBeNull()
    })

    it('preserves NotFoundPage on persisted bfcache pagehide and disposes on non-persisted pagehide', async () => {
      const dispose = mountClientNotFoundFallback()

      await vi.waitFor(() => {
        expect(document.getElementById('not-found-page')).not.toBeNull()
      })

      const persistedEvt = new Event('pagehide') as PageTransitionEvent
      Object.defineProperty(persistedEvt, 'persisted', { value: true })
      window.dispatchEvent(persistedEvt)
      expect(document.getElementById('not-found-page')).not.toBeNull()

      const unloadEvt = new Event('pagehide') as PageTransitionEvent
      Object.defineProperty(unloadEvt, 'persisted', { value: false })
      window.dispatchEvent(unloadEvt)
      expect(document.getElementById('not-found-page')).toBeNull()

      dispose()
    })
  })
})
