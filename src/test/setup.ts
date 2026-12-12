import type * as ThreeNamespace from 'three'
import { vi } from 'vitest'

import { i18n } from '../i18n'
import { LOCALE_LOADERS } from '../i18n/locale-loader'
import { createMockCanvasContext } from './canvas-mock'

import '@testing-library/jest-dom/vitest'

// Preload all registered lazy locale chunks for synchronous unit test switching
await Promise.all(Object.keys(LOCALE_LOADERS).map((code) => i18n.preloadLocale(code)))

const getContextMock = (() =>
  createMockCanvasContext()) as unknown as typeof HTMLCanvasElement.prototype.getContext

if (typeof HTMLCanvasElement !== 'undefined') {
  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    configurable: true,
    writable: true,
    value: getContextMock,
  })
}

interface MockRenderTarget {
  width: number
  height: number
  setSize: ReturnType<typeof vi.fn>
  dispose: ReturnType<typeof vi.fn>
  clone?: () => MockRenderTarget
  texture: Record<string, unknown>
}

interface MockPass {
  enabled?: boolean
  needsSwap?: boolean
}

const createDefaultRenderTarget = (): MockRenderTarget => ({
  width: 800,
  height: 600,
  setSize: vi.fn(),
  dispose: vi.fn(),
  clone: () => createDefaultRenderTarget(),
  texture: {},
})

vi.mock('three', async (importOriginal) => {
  const actual = await importOriginal<typeof ThreeNamespace>()
  return {
    ...actual,
    WebGLRenderer: class {
      domElement = document.createElement('canvas')
      setSize = vi.fn()
      setPixelRatio = vi.fn()
      render = vi.fn()
      dispose = vi.fn()
      toneMapping = 0
      toneMappingExposure = 1
      shadowMap = { enabled: false, type: 0 }
      capabilities = { getMaxAnisotropy: () => 16 }
      info = {
        autoReset: true,
        reset: vi.fn(),
        render: { calls: 12, triangles: 4500, points: 0, lines: 0 },
        memory: { geometries: 10, textures: 8 },
      }
    },
    PMREMGenerator: class {
      compileEquirectangularShader = vi.fn()
      fromEquirectangular = vi.fn(() => ({
        texture: new actual.Texture(),
        dispose: vi.fn(),
      }))
      fromScene = vi.fn(() => ({
        texture: new actual.Texture(),
        dispose: vi.fn(),
      }))
      dispose = vi.fn()
    },
  }
})

vi.mock('three/examples/jsm/postprocessing/EffectComposer.js', () => ({
  EffectComposer: class {
    renderTarget1: MockRenderTarget
    renderTarget2: MockRenderTarget
    writeBuffer: MockRenderTarget
    readBuffer: MockRenderTarget
    passes: MockPass[] = []

    constructor(_renderer?: unknown, renderTarget?: MockRenderTarget) {
      this.renderTarget1 = renderTarget ?? createDefaultRenderTarget()
      this.renderTarget2 = this.renderTarget1.clone
        ? this.renderTarget1.clone()
        : createDefaultRenderTarget()
      this.writeBuffer = this.renderTarget1
      this.readBuffer = this.renderTarget2
    }

    swapBuffers(): void {
      const tmp = this.readBuffer
      this.readBuffer = this.writeBuffer
      this.writeBuffer = tmp
    }

    addPass = vi.fn((pass: MockPass) => {
      this.passes.push(pass)
    })

    render = vi.fn(() => {
      for (const pass of this.passes) {
        if (pass?.enabled === false) {
          continue
        }
        if (pass?.needsSwap) {
          this.swapBuffers()
        }
      }
    })

    setSize = vi.fn()
    dispose = vi.fn()
  },
}))

vi.mock('three/examples/jsm/postprocessing/RenderPass.js', () => ({
  RenderPass: class {
    enabled = true
    needsSwap = false
    setSize = vi.fn()
    dispose = vi.fn()
  },
}))

vi.mock('three/examples/jsm/postprocessing/UnrealBloomPass.js', () => ({
  UnrealBloomPass: class {
    enabled = true
    needsSwap = false
    strength = 1
    radius = 1
    threshold = 1
    setSize = vi.fn()
    dispose = vi.fn()
  },
}))

vi.mock('three/examples/jsm/postprocessing/OutputPass.js', () => ({
  OutputPass: class {
    enabled = true
    needsSwap = true
    setSize = vi.fn()
    dispose = vi.fn()
  },
}))
