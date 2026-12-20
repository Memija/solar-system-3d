import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import type { CelestialBodyData, MoonData } from '../../../../types'
import { createOrbitalBasis } from '../CelestialOrbitalMath'
import {
  clearTrailLine,
  createMeteorSystem,
  createOrbitLine,
  createTrailLine,
  resetMeteorParticle,
  updateMeteorSystem,
  updateTrailLine,
} from './CelestialEffects'

const earthData: CelestialBodyData = {
  name: 'Earth',
  radius: 1,
  distance: 130,
  distanceAU: 1,
  period: 1,
  eccentricity: 0.0167,
  color: 0x3b82f6,
  texture: '',
  description: '',
  imageUrl: '',
}

describe('CelestialEffects', () => {
  it('creates batchable orbit lines with segment tiers for planets, dwarf planets, and moons, and returns null for Sun', () => {
    const basis = createOrbitalBasis(earthData)

    expect(
      createOrbitLine({
        data: { ...earthData, distance: 0 },
        realisticDistances: false,
        isMoon: false,
        orbitalBasis: basis,
        visible: true,
      }),
    ).toBeNull()

    const planetOrbit = createOrbitLine({
      data: earthData,
      realisticDistances: true,
      isMoon: false,
      orbitalBasis: basis,
      visible: true,
    })!
    expect(planetOrbit.geometry.getAttribute('position').count).toBe(256)
    expect(planetOrbit.userData.batchable).toBe(true)

    const dwarfOrbit = createOrbitLine({
      data: { ...earthData, name: 'Pluto', isDwarfPlanet: true },
      realisticDistances: false,
      isMoon: false,
      orbitalBasis: basis,
      visible: false,
    })!
    expect(dwarfOrbit.geometry.getAttribute('position').count).toBe(160)
    expect(dwarfOrbit.visible).toBe(false)

    const moonOrbit = createOrbitLine({
      data: {
        name: 'Moon',
        radius: 0.27,
        distance: 5,
        period: 0.074,
        color: 0,
        description: '',
      } as MoonData,
      realisticDistances: false,
      isMoon: true,
      orbitalBasis: basis,
      visible: true,
    })!
    expect(moonOrbit.geometry.getAttribute('position').count).toBe(64)

    planetOrbit.geometry.dispose()
    ;(planetOrbit.material as THREE.Material).dispose()
    dwarfOrbit.geometry.dispose()
    ;(dwarfOrbit.material as THREE.Material).dispose()
    moonOrbit.geometry.dispose()
    ;(moonOrbit.material as THREE.Material).dispose()
  })

  it('creates, updates, recycles beyond MAX_TRAIL_LENGTH, and clears motion trail lines', () => {
    expect(createTrailLine({ ...earthData, distance: 0 }, true)).toBeNull()

    const trailLine = createTrailLine(earthData, true)!
    expect(trailLine.userData.batchable).toBe(true)
    const trailPositions: THREE.Vector3[] = []

    // First point is appended
    updateTrailLine(trailLine, trailPositions, new THREE.Vector3(10, 0, 0), false)
    expect(trailPositions).toHaveLength(1)

    // Sub-threshold movement is ignored
    updateTrailLine(trailLine, trailPositions, new THREE.Vector3(10.001, 0, 0), false)
    expect(trailPositions).toHaveLength(1)

    // Realistic threshold (0.002) accepts 0.005 movement
    updateTrailLine(trailLine, trailPositions, new THREE.Vector3(10.006, 0, 0), true)
    expect(trailPositions).toHaveLength(2)

    // Exceeding MAX_TRAIL_LENGTH (100) recycles existing Vector3 objects in place
    for (let i = 0; i < 105; i++) {
      updateTrailLine(trailLine, trailPositions, new THREE.Vector3(11 + i, 0, 0), false)
    }
    expect(trailPositions).toHaveLength(100)
    expect(trailLine.geometry.drawRange.count).toBe(100)

    clearTrailLine(trailLine, trailPositions)
    expect(trailPositions).toHaveLength(0)
    expect(trailLine.geometry.drawRange.count).toBe(0)

    // Null trailLine clears positions safely
    trailPositions.push(new THREE.Vector3(1, 2, 3))
    clearTrailLine(null, trailPositions)
    expect(trailPositions).toHaveLength(0)

    trailLine.geometry.dispose()
    ;(trailLine.material as THREE.Material).dispose()
  })

  it('creates, advances, resets on boundary impact/escape, and ignores non-positive steps in meteor system', () => {
    const velocities: THREE.Vector3[] = []
    const meteors = createMeteorSystem(2, velocities, true)
    expect(velocities).toHaveLength(200)
    expect(meteors.visible).toBe(true)

    const posAttr = meteors.geometry.attributes.position as THREE.BufferAttribute
    const posArr = posAttr.array as Float32Array
    const colArr = (meteors.geometry.attributes.color as THREE.BufferAttribute)
      .array as Float32Array
    const snapBefore = Float32Array.from(posArr)

    // Non-positive step is a no-op
    updateMeteorSystem(meteors, velocities, 2, 0, 0)
    expect(Array.from(posArr)).toEqual(Array.from(snapBefore))

    // Normal step moves heads and trails
    updateMeteorSystem(meteors, velocities, 2, 0.01, 0.016)
    expect(posArr[0]).not.toBe(snapBefore[0])

    // Large step drives particles past inner/outer boundaries and triggers resetMeteorParticle
    updateMeteorSystem(meteors, velocities, 2, 5.0)
    resetMeteorParticle(0, 2, posArr, colArr, velocities)
    expect(colArr[0]).toBe(1)
    expect(colArr[5]).toBe(0)

    meteors.geometry.dispose()
    ;(meteors.material as THREE.Material).dispose()
  })
})
