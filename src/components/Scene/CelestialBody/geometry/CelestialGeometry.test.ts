import * as THREE from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { CelestialBodyData, MoonData } from '../../../../types'
import {
  applyBodyMeshScale,
  createHighBodyGeometry,
  createLowBodyGeometry,
  createRingGeometry,
  disposeSharedCelestialGeometries,
  getSharedAtmoHighGeo,
  getSharedAtmoLowGeo,
  getSharedVelArrowGeo,
  getSharedVelPulseGeo,
} from './CelestialGeometry'

describe('CelestialGeometry', () => {
  const origWidth = window.innerWidth

  afterEach(() => {
    disposeSharedCelestialGeometries()
    Object.defineProperty(window, 'innerWidth', { value: origWidth, configurable: true })
  })

  it('caches and disposes shared atmosphere and velocity geometries cleanly', () => {
    const low1 = getSharedAtmoLowGeo()
    expect(getSharedAtmoLowGeo()).toBe(low1)
    expect(low1.userData.shared).toBe(true)

    const high1 = getSharedAtmoHighGeo()
    expect(getSharedAtmoHighGeo()).toBe(high1)

    const pulse1 = getSharedVelPulseGeo()
    expect(getSharedVelPulseGeo()).toBe(pulse1)

    const arrow1 = getSharedVelArrowGeo()
    expect(getSharedVelArrowGeo()).toBe(arrow1)
    expect(arrow1.getIndex()).not.toBeNull()

    const disposeSpy = vi.spyOn(arrow1, 'dispose')
    disposeSharedCelestialGeometries()
    expect(disposeSpy).toHaveBeenCalledTimes(1)
    expect(getSharedVelArrowGeo()).not.toBe(arrow1)
  })

  it('builds low and high LOD geometries across desktop and mobile viewports and applies Haumea scale', () => {
    const sunData = { name: 'Sun', radius: 25 } as CelestialBodyData
    const earthData = { name: 'Earth', radius: 1 } as CelestialBodyData
    const marsData = { name: 'Mars', radius: 0.6 } as CelestialBodyData
    const smallMoon = { name: 'Phobos', radius: 0.1 } as MoonData
    const largeMoon = { name: 'Ganymede', radius: 0.6 } as MoonData
    const mimas = { name: 'Mimas', radius: 0.2 } as MoonData

    const sunLow = createLowBodyGeometry(sunData, false)
    const moonLow = createLowBodyGeometry(smallMoon, true)
    const planetLow = createLowBodyGeometry(marsData, false)
    expect(sunLow.parameters.widthSegments).toBe(32)
    expect(moonLow.parameters.widthSegments).toBe(14)
    expect(planetLow.parameters.widthSegments).toBe(20)

    // Desktop segment budgets
    Object.defineProperty(window, 'innerWidth', { value: 1440, configurable: true })
    expect(createHighBodyGeometry(mimas, true).parameters.widthSegments).toBe(96)
    expect(createHighBodyGeometry(smallMoon, true).parameters.widthSegments).toBe(24)
    expect(createHighBodyGeometry(largeMoon, true).parameters.widthSegments).toBe(32)
    expect(createHighBodyGeometry(earthData, false).parameters.widthSegments).toBe(64)
    expect(createHighBodyGeometry(marsData, false).parameters.widthSegments).toBe(48)

    // Mobile segment budgets
    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true })
    expect(createHighBodyGeometry(mimas, true).parameters.widthSegments).toBe(64)
    expect(createHighBodyGeometry(smallMoon, true).parameters.widthSegments).toBe(18)
    expect(createHighBodyGeometry(largeMoon, true).parameters.widthSegments).toBe(24)
    expect(createHighBodyGeometry(earthData, false).parameters.widthSegments).toBe(40)
    expect(createHighBodyGeometry(marsData, false).parameters.widthSegments).toBe(32)
    expect(getSharedAtmoHighGeo().parameters.widthSegments).toBe(32)

    const mesh = new THREE.Mesh()
    applyBodyMeshScale(mesh, 'Earth')
    expect(mesh.scale).toEqual(new THREE.Vector3(1, 1, 1))
    applyBodyMeshScale(mesh, 'Haumea')
    expect(mesh.scale.x).toBeCloseTo(1.4, 5)
    expect(mesh.scale.y).toBeCloseTo(0.7, 5)
    expect(mesh.scale.z).toBeCloseTo(1.05, 5)

    sunLow.dispose()
    moonLow.dispose()
    planetLow.dispose()
  })

  it('builds single-band, multi-band merged, and empty ring geometries with normalized radial UVs', () => {
    const emptyGeo = createRingGeometry([])
    expect(emptyGeo.attributes.position).toBeUndefined()
    emptyGeo.dispose()

    const singleGeo = createRingGeometry([
      { innerRadius: 10, outerRadius: 20, color: 0xffffff, opacity: 0.8 },
    ])
    expect(singleGeo.attributes.uv.count).toBeGreaterThan(0)
    singleGeo.dispose()

    const mergedGeo = createRingGeometry([
      { innerRadius: 10, outerRadius: 15, color: 0xffffff, opacity: 0.8 },
      { innerRadius: 17, outerRadius: 25, color: 0xffffff, opacity: 0.6 },
    ])
    const uvs = mergedGeo.attributes.uv
    let minU = Infinity
    let maxU = -Infinity
    for (let i = 0; i < uvs.count; i++) {
      minU = Math.min(minU, uvs.getX(i))
      maxU = Math.max(maxU, uvs.getX(i))
    }
    expect(minU).toBeCloseTo(0, 4)
    expect(maxU).toBeCloseTo(1, 4)
    expect(mergedGeo.getIndex()).not.toBeNull()
    mergedGeo.dispose()
  })
})
