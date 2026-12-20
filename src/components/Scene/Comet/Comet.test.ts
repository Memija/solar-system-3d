import * as THREE from 'three'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { CometData } from '../../../types'
import { LineBatcher } from '../../../utils/rendering/line-batcher'
import { Comet } from './Comet'
import { disposeSharedCometResources } from './CometShaders'

function makeCometData(overrides: Partial<CometData> = {}): CometData {
  return {
    name: 'Halley',
    radius: 0.1,
    semiMajorAxis: 10,
    eccentricity: 0.9,
    period: 75,
    inclination: 162.2,
    argumentOfPeriapsis: 111.3,
    longitudeOfAscendingNode: 58.4,
    color: 0xcccccc,
    description: 'Famous comet',
    ...overrides,
  }
}

describe('Comet', () => {
  let parentGroup: THREE.Group

  beforeEach(() => {
    parentGroup = new THREE.Group()
    vi.restoreAllMocks()
  })

  afterEach(() => {
    disposeSharedCometResources()
  })

  it('initializes coma, tail, batchable orbit loop, and deterministic initial angle cleanly', () => {
    const data = makeCometData({ baseLongitude: 1.25 })
    const comet = new Comet(data, parentGroup)

    expect(comet.data).toBe(data)
    expect(comet.angle).toBe(1.25)
    expect(comet.orbitGroup).toBeInstanceOf(THREE.Group)
    expect(comet.mesh).toBeInstanceOf(THREE.Mesh)
    expect(comet.tailParticles).toBeInstanceOf(THREE.Points)
    expect(comet.orbitLine).toBeInstanceOf(THREE.LineLoop)
    expect(comet.orbitLine!.userData.batchable).toBe(true)
    expect(comet.orbitGroup.parent).toBe(comet.baseGroup)
    expect(comet.baseGroup.parent).toBe(parentGroup)

    comet.dispose()
  })

  it('updates Keplerian orbit, sun direction, tail visibility, and shader flow time across deltaTime, simTimePassed, and rawDelta', () => {
    const comet = new Comet(makeCometData({ period: 10 }), parentGroup)
    const mat = comet.tailParticles!.material as THREE.ShaderMaterial
    const initialSunDir = mat.uniforms.sunDirection.value.clone()

    // At angle = 0 (perihelion), tailVisibility is maximal (1.0)
    comet.update(0)
    expect(mat.uniforms.tailVisibility.value).toBeCloseTo(1.0, 5)

    // Stepping forward moves off perihelion, updating sunDirection and reducing tailVisibility
    comet.update(5)
    expect(mat.uniforms.sunDirection.value.equals(initialSunDir)).toBe(false)
    expect(mat.uniforms.tailVisibility.value).toBeLessThan(1.0)

    // Passing simTimePassed and rawDelta drives absolute angle and rawDelta-scaled tail flow
    const timeBefore = mat.uniforms.time.value
    comet.update(0, 20, 0.1)
    expect(mat.uniforms.time.value).toBeCloseTo(timeBefore + 0.115, 5)

    // Calling again with identical simTimePassed hits angle cache without recomputing position
    const posBefore = comet.orbitGroup.position.clone()
    comet.update(0, 20, 0.1)
    expect(comet.orbitGroup.position).toEqual(posBefore)

    comet.dispose()
  })

  it('guards degenerate period=0, parabolic eccentricity>=1, and zero-radius orbits cleanly', () => {
    const degenerate = new Comet(
      makeCometData({ period: 0, eccentricity: 1.0, radius: 0, semiMajorAxis: 0 }),
      parentGroup,
    )
    expect(Number.isFinite(degenerate.b)).toBe(true)
    degenerate.update(1, 50, 0.05)
    expect(Number.isFinite(degenerate.angle)).toBe(true)
    const mat = degenerate.tailParticles!.material as THREE.ShaderMaterial
    expect(mat.uniforms.sunDirection.value).toEqual(new THREE.Vector3(1, 0, 0))
    expect(mat.uniforms.orbitLateral.value).toEqual(new THREE.Vector3(0, 0, 1))
    expect(mat.uniforms.tailVisibility.value).toBeGreaterThanOrEqual(0.15)
    degenerate.dispose()
  })

  it('rebuilds orbit in realistic and schematic modes while preserving hidden orbit visibility', () => {
    const comet = new Comet(makeCometData({ distanceAU: 17, displayRadius: 0.2 }), parentGroup)
    comet.toggleOrbit(false)
    expect(comet.orbitLine!.visible).toBe(false)

    const removeSpy = vi.spyOn(comet.baseGroup, 'remove')
    comet.rebuildOrbit(true, 1.5)

    expect(comet.realisticDistances).toBe(true)
    expect(comet.a).toBe(17 * 130)
    expect(removeSpy).toHaveBeenCalled()
    expect(comet.orbitLine).not.toBeNull()
    expect(comet.orbitLine!.visible).toBe(false)

    // Switching back to schematic mode restores schematic semiMajorAxis and scale
    comet.rebuildOrbit(false)
    expect(comet.realisticDistances).toBe(false)
    expect(comet.a).toBe(10)
    expect(comet.orbitLine!.visible).toBe(false)

    // Fallback distanceAU when data.distanceAU is absent
    const noAuComet = new Comet(makeCometData({ semiMajorAxis: 26 }), parentGroup)
    noAuComet.rebuildOrbit(true)
    expect(noAuComet.a).toBe(260)

    comet.dispose()
    noAuComet.dispose()
  })

  it('scales tail particle drawRange by distance and focus state in updateLOD', () => {
    const comet = new Comet(makeCometData(), parentGroup)
    comet.orbitGroup.position.set(0, 0, 0)
    comet.baseGroup.updateMatrixWorld(true)

    const geo = comet.tailParticles!.geometry

    // Far (> 500 units) -> 22% particles
    comet.updateLOD(new THREE.Vector3(1000, 0, 0), false)
    expect(geo.drawRange.count).toBe(Math.floor(comet.maxTailParticles * 0.22))

    // Mid (220..500 units) -> 45% particles
    comet.updateLOD(new THREE.Vector3(350, 0, 0), false)
    expect(geo.drawRange.count).toBe(Math.floor(comet.maxTailParticles * 0.45))

    // Near (<= 220 units) -> 100% particles
    comet.updateLOD(new THREE.Vector3(100, 0, 0), false)
    expect(geo.drawRange.count).toBe(comet.maxTailParticles)

    // Focused even at far distance -> 100% particles
    comet.updateLOD(new THREE.Vector3(1000, 0, 0), false)
    comet.updateLOD(new THREE.Vector3(1000, 0, 0), true)
    expect(geo.drawRange.count).toBe(comet.maxTailParticles)

    comet.dispose()
    // updateLOD after dispose is a safe no-op
    expect(() => comet.updateLOD(new THREE.Vector3(0, 0, 0), true)).not.toThrow()
  })

  it('disposes non-shared geometries, single/array materials, invalidates LineBatcher, nulls refs, and is safe to call twice', () => {
    const comet = new Comet(makeCometData(), parentGroup)
    const invalidateSpy = vi.spyOn(LineBatcher, 'invalidateTopology')

    // Swap mesh material to an array material to exercise array disposal too
    const matA = new THREE.MeshBasicMaterial()
    const matB = new THREE.MeshBasicMaterial()
    const matADispose = vi.spyOn(matA, 'dispose')
    const matBDispose = vi.spyOn(matB, 'dispose')
    ;(comet.mesh.material as THREE.Material).dispose()
    comet.mesh.material = [matA, matB]

    const comaGeoDispose = vi.spyOn(comet.mesh.geometry, 'dispose')
    const tailGeo = comet.tailParticles!.geometry
    const tailGeoDispose = vi.spyOn(tailGeo, 'dispose')
    const orbitGeoDispose = vi.spyOn(comet.orbitLine!.geometry, 'dispose')
    const orbitMatDispose = vi.spyOn(comet.orbitLine!.material as THREE.Material, 'dispose')

    comet.dispose()

    // Shared coma geometry is NOT disposed by an individual instance
    expect(comaGeoDispose).not.toHaveBeenCalled()
    expect(matADispose).toHaveBeenCalledTimes(1)
    expect(matBDispose).toHaveBeenCalledTimes(1)
    // Shared tail attributes are detached before disposing the instance BufferGeometry
    expect(tailGeo.getAttribute('position')).toBeUndefined()
    expect(tailGeoDispose).toHaveBeenCalledTimes(1)
    expect(orbitGeoDispose).toHaveBeenCalledTimes(1)
    expect(orbitMatDispose).toHaveBeenCalledTimes(1)
    expect(invalidateSpy).toHaveBeenCalledTimes(1)
    expect(comet.tailParticles).toBeNull()
    expect(comet.orbitLine).toBeNull()
    expect(parentGroup.children).toHaveLength(0)

    // Calling dispose() or toggleOrbit() a second time is safe
    expect(() => comet.dispose()).not.toThrow()
    expect(() => comet.toggleOrbit(true)).not.toThrow()
  })
})
