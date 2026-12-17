import * as THREE from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  applyEnvironmentMapToMaterials,
  createSpacecraftMarkerSprite,
  disposeLineObject,
  disposeMaterial,
  disposeMeshHierarchy,
  disposeSpacecraftMarkerSprite,
  getDefaultModelScale,
  getRawModelRadius,
  getSharedMarkerTexture,
  isMeshStandardMaterial,
  resetSharedMarkerTexturesForTest,
  stepSpacecraftBeacon,
  syncSpacecraftMaterialColors,
} from './SpacecraftMaterials'

describe('SpacecraftMaterials', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    resetSharedMarkerTexturesForTest()
  })

  it('resolves default model scales and raw model radii for known and unknown spacecraft', () => {
    expect(getDefaultModelScale('ISS')).toBe(0.5)
    expect(getDefaultModelScale('Hubble Space Telescope')).toBe(0.5)
    expect(getDefaultModelScale('Voyager 1')).toBe(2.0)
    expect(getDefaultModelScale('James Webb Space Telescope')).toBe(1.5)
    expect(getDefaultModelScale('Cassini')).toBe(1.5)
    expect(getDefaultModelScale('Sputnik 1')).toBe(1.5)
    expect(getDefaultModelScale('Apollo 11')).toBe(1.5)
    expect(getDefaultModelScale('Custom Probe')).toBe(1.0)

    expect(getRawModelRadius('ISS')).toBe(0.4)
    expect(getRawModelRadius('Hubble')).toBe(0.3)
    expect(getRawModelRadius('Sputnik 1')).toBe(0.34)
    expect(getRawModelRadius('Apollo 11')).toBe(0.42)
    expect(getRawModelRadius('James Webb')).toBe(0.46)
    expect(getRawModelRadius('Cassini')).toBe(0.46)
    expect(getRawModelRadius('Voyager 2')).toBe(0.54)
    expect(getRawModelRadius('Custom Probe')).toBe(0.24)
  })

  it('disposes single materials, material arrays, lines, non-shared geometries, and marker sprites safely', () => {
    expect(() => disposeMaterial(null)).not.toThrow()
    expect(() => disposeLineObject(null)).not.toThrow()
    expect(() => disposeSpacecraftMarkerSprite(null)).not.toThrow()

    const m1 = new THREE.MeshBasicMaterial()
    const m2 = new THREE.MeshBasicMaterial()
    const m1Spy = vi.spyOn(m1, 'dispose')
    const m2Spy = vi.spyOn(m2, 'dispose')
    disposeMaterial([m1, m2])
    expect(m1Spy).toHaveBeenCalledTimes(1)
    expect(m2Spy).toHaveBeenCalledTimes(1)

    const lineGeo = new THREE.BufferGeometry()
    const lineMat = new THREE.LineBasicMaterial()
    const lineGeoSpy = vi.spyOn(lineGeo, 'dispose')
    const lineMatSpy = vi.spyOn(lineMat, 'dispose')
    disposeLineObject(new THREE.Line(lineGeo, lineMat))
    expect(lineGeoSpy).toHaveBeenCalledTimes(1)
    expect(lineMatSpy).toHaveBeenCalledTimes(1)

    const root = new THREE.Group()
    const sharedGeo = new THREE.BoxGeometry()
    sharedGeo.userData.shared = true
    const ownedGeo = new THREE.BoxGeometry()
    const sharedGeoSpy = vi.spyOn(sharedGeo, 'dispose')
    const ownedGeoSpy = vi.spyOn(ownedGeo, 'dispose')
    root.add(new THREE.Mesh(sharedGeo, new THREE.MeshBasicMaterial()))
    root.add(new THREE.Mesh(ownedGeo, new THREE.MeshBasicMaterial()))
    disposeMeshHierarchy(root)
    expect(sharedGeoSpy).not.toHaveBeenCalled()
    expect(ownedGeoSpy).toHaveBeenCalledTimes(1)
    sharedGeo.dispose()

    // Non-shared marker texture is disposed alongside sprite material; shared texture is preserved
    const parent = new THREE.Group()
    const customTex = new THREE.DataTexture(new Uint8Array(4), 1, 1)
    const customTexSpy = vi.spyOn(customTex, 'dispose')
    const customSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: customTex }))
    parent.add(customSprite)
    disposeSpacecraftMarkerSprite(customSprite)
    expect(customTexSpy).toHaveBeenCalledTimes(1)
    expect(customSprite.parent).toBeNull()

    const sharedSprite = createSpacecraftMarkerSprite(true, true)
    const sharedTexSpy = vi.spyOn(sharedSprite.material.map!, 'dispose')
    parent.add(sharedSprite)
    disposeSpacecraftMarkerSprite(sharedSprite)
    expect(sharedTexSpy).not.toHaveBeenCalled()
  })

  it('builds cached canvas marker textures and falls back to DataTexture when 2D context is unavailable', () => {
    const activeA = getSharedMarkerTexture(true)
    const activeB = getSharedMarkerTexture(true)
    expect(activeA).toBe(activeB)
    expect(activeA.userData.shared).toBe(true)

    resetSharedMarkerTexturesForTest()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    const fallbackActive = getSharedMarkerTexture(true)
    const fallbackInactive = getSharedMarkerTexture(false)
    expect(fallbackActive).toBeInstanceOf(THREE.DataTexture)
    expect(fallbackInactive).toBeInstanceOf(THREE.DataTexture)
    expect(fallbackActive).not.toBe(fallbackInactive)
  })

  it('applies environment maps by PBR bucket and syncs active/inactive standard and basic material colors', () => {
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xffffff })
    chromeMat.userData.pbrBucket = 'chrome'
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x112233 })
    darkMat.userData.pbrBucket = 'dark'
    const defaultStdMat = new THREE.MeshStandardMaterial({ color: 0xaabbcc })
    const basicMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    const materials: THREE.Material[] = [chromeMat, darkMat, defaultStdMat, basicMat]

    expect(isMeshStandardMaterial(chromeMat)).toBe(true)
    expect(isMeshStandardMaterial(basicMat)).toBe(false)

    // Null envMap is a no-op
    applyEnvironmentMapToMaterials(materials, null)
    expect(chromeMat.envMap).toBeNull()

    const envMap = new THREE.Texture()
    applyEnvironmentMapToMaterials(materials, envMap)
    expect(chromeMat.envMap).toBe(envMap)
    expect(chromeMat.envMapIntensity).toBe(1.05)
    expect(darkMat.envMapIntensity).toBe(0.3)
    expect(defaultStdMat.envMapIntensity).toBe(0.65)
    envMap.dispose()

    // Inactive archival tint preserves dark contrast and tints light/basic materials
    syncSpacecraftMaterialColors(materials, false)
    expect(darkMat.color.getHex()).toBe(0xffffff)
    expect(darkMat.emissive.getHex()).toBe(0x0b0d12)
    expect(defaultStdMat.color.getHex()).toBe(0xf4ede2)
    expect(defaultStdMat.emissive.getHex()).toBe(0x1e1b16)
    expect(basicMat.color.getHex()).toBe(0xf59e0b)

    // Restoring active state recovers original colors and emissive buckets
    syncSpacecraftMaterialColors(materials, true)
    expect(darkMat.color.getHex()).toBe(0x112233)
    expect(darkMat.emissive.getHex()).toBe(0x0b0f18)
    expect(defaultStdMat.color.getHex()).toBe(0xaabbcc)
    expect(defaultStdMat.emissive.getHex()).toBe(0x1e2a3d)
    expect(basicMat.color.getHex()).toBe(0x38bdf8)

    materials.forEach((m) => m.dispose())
  })

  it('steps spacecraft telemetry beacon opacity and visibility across active, paused, inactive, and hidden states', () => {
    const geo = new THREE.SphereGeometry(0.04, 4, 4)
    const mat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 })
    const beacon = new THREE.Mesh(geo, mat)

    // Null guard returns timer unchanged
    expect(stepSpacecraftBeacon(null, mat, true, true, 1.5, 0.1)).toBe(1.5)

    // Hidden state turns mesh off without advancing timer
    expect(stepSpacecraftBeacon(beacon, mat, false, true, 1.5, 0.25)).toBe(1.5)
    expect(beacon.visible).toBe(false)

    // Active state with step === 0 holds steady opacity
    expect(stepSpacecraftBeacon(beacon, mat, true, true, 0, 0)).toBe(0)
    expect(beacon.visible).toBe(true)
    expect(mat.opacity).toBe(0.85)

    // Active state with positive step pulses high (>0.3) and low (<=0.3)
    const tHigh = stepSpacecraftBeacon(beacon, mat, true, true, 0, Math.PI / 8)
    expect(tHigh).toBeCloseTo(Math.PI / 2, 5)
    expect(mat.opacity).toBe(0.95)

    const tLow = stepSpacecraftBeacon(beacon, mat, true, true, Math.PI, 0.05)
    expect(tLow).toBeCloseTo(Math.PI + 0.2, 5)
    expect(mat.opacity).toBe(0.35)

    // Inactive beacon holds warm muted steady opacity
    expect(stepSpacecraftBeacon(beacon, mat, true, false, 2.0, 0.5)).toBe(2.0)
    expect(mat.opacity).toBe(0.68)
    expect(beacon.visible).toBe(true)

    geo.dispose()
    mat.dispose()
  })
})
