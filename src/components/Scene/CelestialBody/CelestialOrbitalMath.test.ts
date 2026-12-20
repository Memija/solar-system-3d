import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import type { CelestialBodyData, KeplerianState, MoonData } from '../../../types'
import {
  applyBodyOrbitScale,
  AU_SCENE_SCALE,
  computeBodyKeplerianState,
  computeFreeSpinRotation,
  computeInitialAngle,
  computeOrbitalAngle,
  computeRealisticScale,
  createOrbitalBasis,
  createTiltGroup,
  getOrbitDirection,
  REALISTIC_RADIUS_FACTOR,
  stepBodyRuntimeEffects,
  type UpdatableCelestialVisuals,
} from './CelestialOrbitalMath'

const earthData: CelestialBodyData = {
  name: 'Earth',
  radius: 1,
  displayRadius: 1,
  distance: 130,
  distanceAU: 1,
  period: 1,
  eccentricity: 0.0167,
  color: 0x3b82f6,
  texture: 'earth.jpg',
  description: 'Earth',
  imageUrl: 'earth.jpg',
  axialTilt: 23.44,
  baseLongitude: 1.75,
}

describe('CelestialOrbitalMath', () => {
  it('computes deterministic initial angles, orbit direction, and orbital angle updates', () => {
    expect(computeInitialAngle(earthData)).toBe(1.75)

    const noLongData = { ...earthData, baseLongitude: undefined }
    const a1 = computeInitialAngle(noLongData)
    const a2 = computeInitialAngle(noLongData)
    expect(a1).toBe(a2)
    expect(a1).toBeGreaterThanOrEqual(0)
    expect(a1).toBeLessThan(Math.PI * 2)

    const retroMoon: MoonData = {
      name: 'Triton',
      radius: 0.2,
      distance: 10,
      period: 0.016,
      color: 0xffffff,
      description: 'Triton',
      retrograde: true,
    }
    expect(getOrbitDirection(earthData)).toBe(1)
    expect(getOrbitDirection(retroMoon)).toBe(-1)

    // Prograde deltaTime & simTimePassed, retrograde, and zero-period stationary body
    const nextDelta = computeOrbitalAngle(earthData, 0, 1)
    expect(nextDelta).toBeCloseTo(0.5, 5)
    const nextSim = computeOrbitalAngle(earthData, 0, 0, 2)
    expect(nextSim).toBeCloseTo(2.75, 5)
    const nextRetro = computeOrbitalAngle(retroMoon, Math.PI, 0.01)
    expect(nextRetro).toBeLessThan(Math.PI)
    const stationary = computeOrbitalAngle({ ...earthData, period: 0 }, 1.0, 5)
    expect(stationary).toBe(1.0)
  })

  it('computes Keplerian state for planets in schematic/realistic modes and Sun origin', () => {
    const basis = createOrbitalBasis(earthData)
    const out: KeplerianState = { x: 9, y: 9, z: 9, tx: 0, ty: 0, tz: 0 }

    computeBodyKeplerianState({ ...earthData, distance: 0 }, 0, false, 1, basis, out)
    expect(out).toEqual({ x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: -1 })

    computeBodyKeplerianState(earthData, 0, false, 1, basis, out)
    expect(Math.hypot(out.x, out.y, out.z)).toBeCloseTo(130, 3)

    computeBodyKeplerianState(earthData, 0, true, 1, basis, out)
    expect(Math.hypot(out.x, out.y, out.z)).toBeCloseTo(AU_SCENE_SCALE * (1 - 0.0167), 0)
  })

  it('computes free spin rotation for journey smooth spin, Earth GMST, Haumea, custom periods, and deltaTime', () => {
    expect(computeFreeSpinRotation(earthData, 1.0, true, 0, 0, 0.5)).toBeCloseTo(1.14, 5)

    // Earth GMST at J2000 (simTimePassed = 0)
    const earthSpin = computeFreeSpinRotation(earthData, 0, false, 0, 0)
    expect(Number.isFinite(earthSpin)).toBe(true)

    // Haumea rapid rotation fallback (~0.16314 days)
    const haumea = { ...earthData, name: 'Haumea' }
    const haumeaSpin = computeFreeSpinRotation(haumea, 0, false, 0, 0.1)
    expect(haumeaSpin).toBeGreaterThan(0)

    // Custom rotationPeriodDays + baseRotation
    const mars = { ...earthData, name: 'Mars', rotationPeriodDays: 1.026, baseRotation: 0.5 }
    const marsSpin = computeFreeSpinRotation(mars, 0, false, 0, 0)
    expect(marsSpin).toBeCloseTo(0.5, 5)

    // DeltaTime fallback when simTimePassed is omitted
    const deltaSpin = computeFreeSpinRotation(mars, 0.2, false, 0.01)
    expect(deltaSpin).toBeGreaterThan(0.2)
  })

  it('steps cloud drift, solar plasma, aurora time, velocity vector, and forced matrix updates', () => {
    const orbitGroup = new THREE.Group()
    orbitGroup.matrixAutoUpdate = false
    const orbitMatrixSpy = vi.spyOn(orbitGroup, 'updateMatrix')

    const mesh = new THREE.Mesh()
    mesh.rotation.y = 0.5
    mesh.matrixAutoUpdate = false
    const meshMatrixSpy = vi.spyOn(mesh, 'updateMatrix')

    const cloudMesh = new THREE.Mesh()
    const shaderMaterial = new THREE.ShaderMaterial({ uniforms: { time: { value: 0 } } })
    const auroraMaterial = new THREE.ShaderMaterial({ uniforms: { time: { value: 0 } } })
    const velocityVectorGroup = new THREE.Group()
    const velocityPulseChevron = new THREE.Mesh()

    const body: UpdatableCelestialVisuals = {
      data: earthData,
      mesh,
      cloudMesh,
      shaderMaterial,
      auroraMaterial,
      velocityVectorGroup,
      velocityPulseChevron,
      orbitGroup,
      tiltGroup: new THREE.Group(),
      cloudDriftOffset: 0,
      hasInitializedVelocityTransform: false,
    }

    stepBodyRuntimeEffects(
      body,
      { x: 130, y: 0, z: 0, tx: 0, ty: 0, tz: -1 },
      false,
      0.1,
      0.05,
      true,
    )

    expect(body.cloudDriftOffset).toBeGreaterThan(0)
    expect(cloudMesh.rotation.y).toBeCloseTo(0.5 + body.cloudDriftOffset, 5)
    expect(shaderMaterial.uniforms.time.value).toBeCloseTo(0.0225, 5)
    expect(auroraMaterial.uniforms.time.value).toBeCloseTo(0.09, 5)
    expect(body.hasInitializedVelocityTransform).toBe(true)
    expect(orbitMatrixSpy).toHaveBeenCalled()
    expect(meshMatrixSpy).toHaveBeenCalled()

    // Fallback when rawDelta is 0 uses deltaTime for plasma shader
    stepBodyRuntimeEffects(body, { x: 130, y: 0, z: 0, tx: 0, ty: 0, tz: -1 }, false, 0.2, 0, false)
    expect(shaderMaterial.uniforms.time.value).toBeCloseTo(0.2225, 5)
  })

  it('creates tiltGroup and applies realistic/schematic orbit scales with zero-radius guard', () => {
    const tilted = createTiltGroup(23.5)
    expect(tilted.rotation.x).toBeCloseTo((-23.5 * Math.PI) / 180, 6)
    expect(tilted.matrixAutoUpdate).toBe(false)

    const flat = createTiltGroup(undefined)
    expect(flat.rotation.x).toBe(0)

    expect(computeRealisticScale(earthData, false, 1)).toEqual({ scale: 1, currentRadius: 1 })
    const realScale = computeRealisticScale(earthData, true, 2)
    expect(realScale.currentRadius).toBeCloseTo(REALISTIC_RADIUS_FACTOR * 2, 8)
    expect(realScale.scale).toBeCloseTo(REALISTIC_RADIUS_FACTOR * 2, 8)

    // Zero-radius guard avoids Infinity/NaN
    const zeroScale = computeRealisticScale({ ...earthData, radius: 0, displayRadius: 0 }, true, 1)
    expect(Number.isFinite(zeroScale.scale)).toBe(true)

    const tiltGroup = new THREE.Group()
    const velocityVectorGroup = new THREE.Group()
    const trailGeo = new THREE.BufferGeometry()
    const trailLine = new THREE.Line(trailGeo, new THREE.LineBasicMaterial())
    const trailPositions = [new THREE.Vector3(1, 2, 3)]
    const labelSprite = new THREE.Sprite()

    applyBodyOrbitScale(
      {
        data: earthData,
        tiltGroup,
        velocityVectorGroup,
        trailLine,
        trailPositions,
        labelSprite,
      },
      true,
      1,
    )

    expect(tiltGroup.scale.x).toBeCloseTo(REALISTIC_RADIUS_FACTOR, 8)
    expect(velocityVectorGroup.scale.x).toBeCloseTo(REALISTIC_RADIUS_FACTOR, 8)
    expect(trailPositions).toHaveLength(0)
    expect(trailGeo.drawRange.count).toBe(0)
    expect(labelSprite.position.y).toBeCloseTo(REALISTIC_RADIUS_FACTOR * 1.35, 8)
  })
})
