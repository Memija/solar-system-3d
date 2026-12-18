import * as THREE from 'three'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { EventBus, PreferencesManager } from '../../../../store'
import type { CelestialBody } from '../../CelestialBody'
import type { Comet } from '../../Comet'
import type { Spacecraft } from '../../Spacecraft'
import {
  clearSceneMeasureTargets,
  createMeasureCacheState,
  createMeasureToolsInScene,
  type MeasureControllerHost,
  selectSceneMeasureTarget,
  toggleSceneMeasureMode,
  updateMeasureLabelSprite,
  updateSceneMeasurement,
} from './SceneMeasureController'

function createMockMeasureHost(): MeasureControllerHost {
  const earthMesh = new THREE.Mesh()
  earthMesh.position.set(130, 0, 0)
  const marsMesh = new THREE.Mesh()
  marsMesh.position.set(200, 0, 0)
  const jupiterMesh = new THREE.Mesh()
  jupiterMesh.position.set(400, 0, 0)

  const earth = { data: { name: 'Earth' }, mesh: earthMesh, moons: [] } as unknown as CelestialBody
  const mars = { data: { name: 'Mars' }, mesh: marsMesh, moons: [] } as unknown as CelestialBody
  const jupiter = {
    data: { name: 'Jupiter' },
    mesh: jupiterMesh,
    moons: [],
  } as unknown as CelestialBody

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera()
  camera.position.set(0, 100, 400)

  const host: MeasureControllerHost = {
    scene,
    camera,
    planets: [earth, mars, jupiter],
    comets: [] as Comet[],
    spacecrafts: [] as Spacecraft[],
    realisticDistances: false,
    measureMode: true,
    measureTargetA: null,
    measureTargetB: null,
    measureLine: null,
    measureLabel: null,
    currentMeasureDistance: null,
    markRenderDirty: vi.fn(),
    createMeasureTools: () => {
      const tools = createMeasureToolsInScene(scene)
      host.measureLine = tools.measureLine
      host.measureLabel = tools.measureLabel
    },
    updateMeasureLabel: (text: string) => updateMeasureLabelSprite(host.measureLabel, text),
    getAstronomicalPositionAU: (target, outVec) => {
      if (target === earth) {
        return outVec.set(1, 0, 0)
      }
      if (target === mars) {
        return outVec.set(1.5, 0, 0)
      }
      return outVec.set(1.0005, 0, 0)
    },
  }

  return host
}

describe('SceneMeasureController', () => {
  beforeEach(() => {
    PreferencesManager.reset()
    vi.restoreAllMocks()
  })

  it('creates measure tools, draws sprite labels with caching and rect fallback', () => {
    const scene = new THREE.Scene()
    const { measureLine, measureLabel } = createMeasureToolsInScene(scene)
    expect(scene.children).toContain(measureLine)
    expect(scene.children).toContain(measureLabel)

    // Null guard
    expect(() => updateMeasureLabelSprite(null, 'test')).not.toThrow()

    // Draws text and caches lastText
    const canvas = measureLabel.material.map!.image as HTMLCanvasElement
    const ctx = canvas.getContext('2d')!
    vi.spyOn(canvas, 'getContext').mockReturnValue(ctx as unknown as never)
    const fillTextSpy = vi.spyOn(ctx, 'fillText')
    updateMeasureLabelSprite(measureLabel, 'Dist: 0.500 AU / 74.80 Mkm')
    expect(fillTextSpy).toHaveBeenCalledTimes(1)

    // Same text hits cache without redrawing
    updateMeasureLabelSprite(measureLabel, 'Dist: 0.500 AU / 74.80 Mkm')
    expect(fillTextSpy).toHaveBeenCalledTimes(1)

    // Fallback when roundRect is absent and text requires wider canvas
    vi.spyOn(ctx, 'measureText').mockReturnValue({ width: 700 } as TextMetrics)
    const origRoundRect = (ctx as unknown as { roundRect?: unknown }).roundRect
    ;(ctx as unknown as { roundRect?: unknown }).roundRect = undefined
    const rectSpy = vi.spyOn(ctx, 'rect')
    try {
      updateMeasureLabelSprite(measureLabel, 'Very Wide Measurement Label Text')
      expect(canvas.width).toBe(780)
      expect(rectSpy).toHaveBeenCalled()
    } finally {
      ;(ctx as unknown as { roundRect?: unknown }).roundRect = origRoundRect
    }
  })

  it('toggles measure mode, selects/clears targets, and caches rounded AU updates', () => {
    const host = createMockMeasureHost()
    const cache = createMeasureCacheState()
    const emitSpy = vi.spyOn(EventBus, 'emit')

    // Toggling off hides visuals and emits event
    toggleSceneMeasureMode(host, false)
    expect(host.measureMode).toBe(false)
    expect(emitSpy).toHaveBeenCalledWith('measure-mode-changed', {
      active: false,
      targetA: null,
      targetB: null,
    })

    // Updating while disabled hides tools cleanly
    updateSceneMeasurement(host, cache)
    expect(host.currentMeasureDistance).toBeNull()

    // Toggle on lazily creates tools
    toggleSceneMeasureMode(host, true)
    expect(host.measureLine).not.toBeNull()
    expect(host.measureLabel).not.toBeNull()

    // Unknown target is a no-op
    selectSceneMeasureTarget(host, cache, 'Missing')
    expect(host.measureTargetA).toBeNull()

    // Select A then B computes distance
    selectSceneMeasureTarget(host, cache, 'Earth')
    expect(host.measureTargetA).toBe(host.planets[0])
    expect(host.measureTargetB).toBeNull()

    selectSceneMeasureTarget(host, cache, 'Mars')
    expect(host.measureTargetB).toBe(host.planets[1])
    expect(host.measureLine!.visible).toBe(true)
    expect(host.measureLabel!.visible).toBe(true)
    expect(host.currentMeasureDistance!.distanceAUVal).toBeCloseTo(0.5, 5)

    // Second measurement frame with same rounded AU hits cache branch
    const updateLabelSpy = vi.spyOn(host, 'updateMeasureLabel')
    updateSceneMeasurement(host, cache)
    expect(updateLabelSpy).not.toHaveBeenCalled()

    // High-precision (< 0.001 AU) + realisticDistances path
    host.realisticDistances = true
    host.measureTargetB = host.planets[2]
    updateSceneMeasurement(host, cache)
    expect(host.currentMeasureDistance!.distanceAUVal).toBeCloseTo(0.0005, 6)

    // Selecting third body resets B and selects new A; clear clears both
    selectSceneMeasureTarget(host, cache, 'Jupiter')
    expect(host.measureTargetA).toBe(host.planets[2])
    expect(host.measureTargetB).toBeNull()

    clearSceneMeasureTargets(host)
    expect(host.measureTargetA).toBeNull()
    expect(host.measureTargetB).toBeNull()
  })
})
