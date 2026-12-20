import * as THREE from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  COMA_FRAGMENT_SHADER,
  COMA_VERTEX_SHADER,
  createComaMaterial,
  createTailMaterial,
  DESKTOP_TAIL_PARTICLES,
  disposeSharedCometResources,
  getOrCreateSharedComaGeometry,
  getOrCreateSharedTailAttributes,
  MOBILE_TAIL_PARTICLES,
  TAIL_FRAGMENT_SHADER,
  TAIL_VERTEX_SHADER,
} from './CometShaders'

describe('CometShaders', () => {
  afterEach(() => {
    disposeSharedCometResources()
  })

  it('includes logarithmic depth hooks and required uniforms in coma and tail shaders', () => {
    expect(COMA_VERTEX_SHADER).toContain('#include <logdepthbuf_vertex>')
    expect(COMA_FRAGMENT_SHADER).toContain('#include <logdepthbuf_fragment>')
    expect(TAIL_VERTEX_SHADER).toContain('#include <logdepthbuf_vertex>')
    expect(TAIL_FRAGMENT_SHADER).toContain('#include <logdepthbuf_fragment>')

    const comaMat = createComaMaterial(0x88ccff)
    expect(comaMat.blending).toBe(THREE.AdditiveBlending)
    expect(comaMat.depthWrite).toBe(false)
    expect(comaMat.uniforms.color.value).toBeInstanceOf(THREE.Color)
    comaMat.dispose()

    const tailMat = createTailMaterial(0.25)
    expect(tailMat.uniforms.nucleusRadius.value).toBe(0.25)
    expect(tailMat.uniforms.tailVisibility.value).toBe(1)
    expect(tailMat.uniforms.sunDirection.value).toEqual(new THREE.Vector3(1, 0, 0))
    expect(tailMat.uniforms.orbitLateral.value).toEqual(new THREE.Vector3(0, 0, 1))
    tailMat.dispose()
  })

  it('caches and disposes shared coma geometry cleanly', () => {
    const geo1 = getOrCreateSharedComaGeometry()
    const geo2 = getOrCreateSharedComaGeometry()
    expect(geo1).toBe(geo2)
    expect(geo1.userData.shared).toBe(true)

    const disposeSpy = vi.spyOn(geo1, 'dispose')
    disposeSharedCometResources()
    expect(disposeSpy).toHaveBeenCalledTimes(1)

    const geo3 = getOrCreateSharedComaGeometry()
    expect(geo3).not.toBe(geo1)
  })

  it('builds deterministic cached desktop and mobile tail attributes with ion and dust particle mix', () => {
    const desktopA = getOrCreateSharedTailAttributes(false)
    const desktopB = getOrCreateSharedTailAttributes(false)
    expect(desktopA).toBe(desktopB)
    expect(desktopA.count).toBe(DESKTOP_TAIL_PARTICLES)
    expect(desktopA.position.count).toBe(DESKTOP_TAIL_PARTICLES)
    expect(desktopA.lifetime.count).toBe(DESKTOP_TAIL_PARTICLES)
    expect(desktopA.tailKind.count).toBe(DESKTOP_TAIL_PARTICLES)

    const mobileA = getOrCreateSharedTailAttributes(true)
    const mobileB = getOrCreateSharedTailAttributes(true)
    expect(mobileA).toBe(mobileB)
    expect(mobileA).not.toBe(desktopA)
    expect(mobileA.count).toBe(MOBILE_TAIL_PARTICLES)

    // Verify ion (0) and dust (1) tail kinds are both populated deterministically
    expect(mobileA.tailKind.getX(0)).toBe(0)
    expect(mobileA.tailKind.getX(5)).toBe(1)

    // Rebuilding after disposeSharedCometResources produces identical deterministic buffers
    const firstPosX = mobileA.position.getX(0)
    disposeSharedCometResources()
    const mobileC = getOrCreateSharedTailAttributes(true)
    expect(mobileC).not.toBe(mobileA)
    expect(mobileC.position.getX(0)).toBe(firstPosX)
  })
})
