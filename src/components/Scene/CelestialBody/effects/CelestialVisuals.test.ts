import * as THREE from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { CelestialBodyData, MoonData } from '../../../../types'
import { disposeSharedCelestialGeometries } from '../geometry/CelestialGeometry'
import {
  advanceVelocityPulse,
  createAxesHelper,
  createLabelSprite,
  createVelocityVectorRig,
  disposeSharedCelestialVisuals,
  getOrbitalSpeed,
  getSharedPlaceholderSpriteTex,
  getVelocityBodyScale,
  getVelocityPulseCycle,
  refreshBodyLabelTexture,
  renderBodyLabelTexture,
  renderLabelCanvas,
  renderVelocityLabelTexture,
  updateVelocityVectorRig,
} from './CelestialVisuals'

const earthData: CelestialBodyData = {
  name: 'Earth',
  radius: 1,
  distance: 130,
  period: 1,
  color: 0x3b82f6,
  texture: '',
  description: '',
  imageUrl: '',
}

describe('CelestialVisuals', () => {
  afterEach(() => {
    disposeSharedCelestialVisuals()
    disposeSharedCelestialGeometries()
    vi.restoreAllMocks()
  })

  it('computes orbital speeds, velocity scales, and advances shared pulse cycle cleanly', () => {
    expect(getOrbitalSpeed(earthData)).toBe(29.8)
    expect(
      getOrbitalSpeed({ ...earthData, name: 'Exoplanet', distance: 4, period: 8 }),
    ).toBeCloseTo(14.9, 1)
    expect(getOrbitalSpeed({ ...earthData, name: 'Static', distance: 0, period: 0 })).toBe(20.0)

    expect(getVelocityBodyScale(0.05)).toBe(0.12)
    expect(getVelocityBodyScale(0.5)).toBe(0.5)
    expect(getVelocityBodyScale(100)).toBe(2.8)

    // Non-positive delta is a no-op
    advanceVelocityPulse(0)
    expect(getVelocityPulseCycle()).toBe(0)

    const rig = createVelocityVectorRig(earthData, false, true)!
    advanceVelocityPulse(0.2)
    expect(getVelocityPulseCycle()).toBeCloseTo(0.5, 5)
    expect((rig.pulseChevron.material as THREE.MeshBasicMaterial).opacity).toBeCloseTo(0.9, 5)

    // Shared placeholder sprite texture is cached and marked shared
    const tex = getSharedPlaceholderSpriteTex()
    expect(getSharedPlaceholderSpriteTex()).toBe(tex)
    expect(tex.userData.shared).toBe(true)

    rig.labelSprite.material.dispose()
  })

  it('creates velocity vector rigs only for eligible bodies and updates orientation safely including zero tangent', () => {
    expect(
      createVelocityVectorRig({ ...earthData, name: 'Sun', distance: 0 }, false, true),
    ).toBeNull()
    expect(
      createVelocityVectorRig(
        {
          name: 'Io',
          radius: 0.2,
          distance: 5,
          period: 0.01,
          color: 0,
          description: '',
        } as MoonData,
        true,
        true,
      ),
    ).toBeNull()

    const moonRig = createVelocityVectorRig(
      {
        name: 'Moon',
        radius: 0.27,
        distance: 5,
        period: 0.074,
        color: 0x888888,
        description: '',
      } as MoonData,
      true,
      true,
    )
    expect(moonRig).not.toBeNull()

    // Update rig with normal tangent (Haumea extra clearance) and degenerate zero tangent
    const haumea = { ...earthData, name: 'Haumea', radius: 0.4 }
    updateVelocityVectorRig(
      moonRig!.group,
      moonRig!.pulseChevron,
      haumea,
      { x: 10, y: 0, z: 0, tx: 0, ty: 0, tz: -1 },
      1,
      true,
    )
    expect(moonRig!.group.position.z).toBeLessThan(0)

    updateVelocityVectorRig(
      moonRig!.group,
      moonRig!.pulseChevron,
      earthData,
      { x: 10, y: 0, z: 0, tx: 0, ty: 0, tz: 0 },
      1,
      true,
    )
    expect(Number.isFinite(moonRig!.group.quaternion.x)).toBe(true)
    expect(moonRig!.group.position.z).toBeGreaterThan(0)

    // Rendering velocity label replaces shared placeholder then disposes old custom texture on re-render
    renderVelocityLabelTexture(moonRig!.labelSprite, 1.0)
    const firstTex = moonRig!.labelSprite.material.map!
    const disposeFirstSpy = vi.spyOn(firstTex, 'dispose')
    renderVelocityLabelTexture(moonRig!.labelSprite, 2.5)
    expect(disposeFirstSpy).toHaveBeenCalledTimes(1)

    moonRig!.labelSprite.material.map?.dispose()
    moonRig!.labelSprite.material.dispose()
  })

  it('creates, renders, refreshes body label sprites, and builds axes helpers except for Sun', () => {
    const sprite = createLabelSprite(2, true)
    expect(sprite.position.y).toBeCloseTo(2.7, 5)

    renderBodyLabelTexture(sprite, earthData)
    const tex = sprite.material.map!
    expect(tex.userData?.shared).toBeFalsy()

    // Refreshing re-renders in-place on existing canvas and marks texture for upload
    const prevVersion = tex.version
    refreshBodyLabelTexture(sprite, earthData)
    expect(tex.version).toBeGreaterThan(prevVersion)

    // Null context guard in renderLabelCanvas & missing map guard in refreshBodyLabelTexture
    const nullCanvas = document.createElement('canvas')
    vi.spyOn(nullCanvas, 'getContext').mockReturnValue(null)
    expect(() => renderLabelCanvas(nullCanvas, earthData)).not.toThrow()

    sprite.material.map = null
    expect(() => refreshBodyLabelTexture(sprite, earthData)).not.toThrow()

    tex.dispose()
    sprite.material.dispose()

    expect(createAxesHelper({ ...earthData, name: 'Sun' }, true)).toBeNull()
    const axes = createAxesHelper(earthData, true)!
    expect(axes).toBeInstanceOf(THREE.AxesHelper)
    expect(axes.visible).toBe(true)
    axes.geometry.dispose()
    ;(axes.material as THREE.Material).dispose()
  })
})
