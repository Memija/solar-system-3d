import type * as THREE from 'three'
import type { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { exportObservatoryScreenshot } from './screenshot-exporter'

describe('exportObservatoryScreenshot', () => {
  const originalCreateObjectURL = URL.createObjectURL
  const originalRevokeObjectURL = URL.revokeObjectURL

  beforeEach(() => {
    vi.useFakeTimers()
    URL.createObjectURL = vi.fn(() => 'blob:mock-screenshot')
    URL.revokeObjectURL = vi.fn()
  })

  afterEach(() => {
    vi.useRealTimers()
    URL.createObjectURL = originalCreateObjectURL
    URL.revokeObjectURL = originalRevokeObjectURL
  })

  it('returns early when renderer is missing', () => {
    const composer = { render: vi.fn() } as unknown as EffectComposer
    exportObservatoryScreenshot(
      null as unknown as THREE.WebGLRenderer,
      composer,
      'Earth',
      new Date('2026-01-15T00:00:00Z'),
    )
    expect(composer.render).not.toHaveBeenCalled()
  })

  it('renders composer, composites telemetry watermark, and downloads a PNG', () => {
    const srcCanvas = document.createElement('canvas')
    srcCanvas.width = 800
    srcCanvas.height = 600
    const renderer = { domElement: srcCanvas } as unknown as THREE.WebGLRenderer
    const composer = { render: vi.fn() } as unknown as EffectComposer

    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const toBlobSpy = vi
      .spyOn(HTMLCanvasElement.prototype, 'toBlob')
      .mockImplementation((callback) => {
        callback(new Blob(['png'], { type: 'image/png' }))
      })

    exportObservatoryScreenshot(renderer, composer, 'Mars', new Date('2026-06-21T12:00:00Z'))

    expect(composer.render).toHaveBeenCalledTimes(1)
    expect(toBlobSpy).toHaveBeenCalledWith(expect.any(Function), 'image/png')
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1)
    expect(clickSpy).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(1000)
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-screenshot')
  })

  it('handles null blob and thrown toBlob exceptions gracefully', () => {
    const srcCanvas = document.createElement('canvas')
    srcCanvas.width = 400
    srcCanvas.height = 300
    const renderer = { domElement: srcCanvas } as unknown as THREE.WebGLRenderer
    const composer = { render: vi.fn() } as unknown as EffectComposer

    const toBlobSpy = vi
      .spyOn(HTMLCanvasElement.prototype, 'toBlob')
      .mockImplementationOnce((cb) => cb(null))
      .mockImplementationOnce(() => {
        throw new Error('tainted canvas')
      })
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

    exportObservatoryScreenshot(renderer, composer, '', new Date('2026-01-01T00:00:00Z'))
    expect(URL.createObjectURL).not.toHaveBeenCalled()

    exportObservatoryScreenshot(renderer, composer, 'Saturn', new Date('2026-01-01T00:00:00Z'))
    expect(toBlobSpy).toHaveBeenCalledTimes(2)
    expect(warnSpy).toHaveBeenCalled()
  })
})
