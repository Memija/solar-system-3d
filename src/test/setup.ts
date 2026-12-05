import type * as ThreeNamespace from 'three'
import { vi } from 'vitest'

import { i18n } from '../i18n'

import '@testing-library/jest-dom/vitest'

// Preload lazy locale chunks for synchronous unit test switching
await Promise.all(['bs', 'de', 'id', 'pl', 'sr'].map((code) => i18n.preloadLocale(code)))

interface MockCanvasContext {
  fillRect: ReturnType<typeof vi.fn>
  clearRect: ReturnType<typeof vi.fn>
  getImageData: ReturnType<typeof vi.fn>
  putImageData: ReturnType<typeof vi.fn>
  createImageData: ReturnType<typeof vi.fn>
  createLinearGradient: ReturnType<typeof vi.fn>
  createRadialGradient: ReturnType<typeof vi.fn>
  setTransform: ReturnType<typeof vi.fn>
  drawImage: ReturnType<typeof vi.fn>
  save: ReturnType<typeof vi.fn>
  fillText: ReturnType<typeof vi.fn>
  strokeText: ReturnType<typeof vi.fn>
  restore: ReturnType<typeof vi.fn>
  beginPath: ReturnType<typeof vi.fn>
  moveTo: ReturnType<typeof vi.fn>
  lineTo: ReturnType<typeof vi.fn>
  bezierCurveTo: ReturnType<typeof vi.fn>
  quadraticCurveTo: ReturnType<typeof vi.fn>
  setLineDash: ReturnType<typeof vi.fn>
  roundRect: ReturnType<typeof vi.fn>
  closePath: ReturnType<typeof vi.fn>
  stroke: ReturnType<typeof vi.fn>
  translate: ReturnType<typeof vi.fn>
  scale: ReturnType<typeof vi.fn>
  rotate: ReturnType<typeof vi.fn>
  arc: ReturnType<typeof vi.fn>
  ellipse: ReturnType<typeof vi.fn>
  fill: ReturnType<typeof vi.fn>
  measureText: ReturnType<typeof vi.fn>
  transform: ReturnType<typeof vi.fn>
  rect: ReturnType<typeof vi.fn>
  clip: ReturnType<typeof vi.fn>
}

const createMockCanvasContext = (): MockCanvasContext => ({
  fillRect: vi.fn(),
  clearRect: vi.fn(),
  getImageData: vi.fn(() => ({ data: new Uint8ClampedArray(16) })),
  putImageData: vi.fn(),
  createImageData: vi.fn(() => ({ data: new Uint8ClampedArray(16) })),
  createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
  createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
  setTransform: vi.fn(),
  drawImage: vi.fn(),
  save: vi.fn(),
  fillText: vi.fn(),
  strokeText: vi.fn(),
  restore: vi.fn(),
  beginPath: vi.fn(),
  moveTo: vi.fn(),
  lineTo: vi.fn(),
  bezierCurveTo: vi.fn(),
  quadraticCurveTo: vi.fn(),
  setLineDash: vi.fn(),
  roundRect: vi.fn(),
  closePath: vi.fn(),
  stroke: vi.fn(),
  translate: vi.fn(),
  scale: vi.fn(),
  rotate: vi.fn(),
  arc: vi.fn(),
  ellipse: vi.fn(),
  fill: vi.fn(),
  measureText: vi.fn((text?: string) => ({ width: (text?.length || 6) * 14 })),
  transform: vi.fn(),
  rect: vi.fn(),
  clip: vi.fn(),
})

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
  clone: () => ({
    width: 800,
    height: 600,
    setSize: vi.fn(),
    dispose: vi.fn(),
    texture: {},
  }),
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
