import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import { LineBatcher } from '../../../../utils/rendering/line-batcher'
import {
  type DisposableCelestialTarget,
  disposeCelestialResources,
  disposeMaterial,
  disposeRenderable,
  disposeVelocityVectorGroup,
} from './CelestialDisposal'

describe('CelestialDisposal', () => {
  it('disposes null, single, and array materials and respects shared geometry flags', () => {
    expect(() => disposeMaterial(null)).not.toThrow()
    expect(() => disposeMaterial(undefined)).not.toThrow()
    expect(() => disposeRenderable(null)).not.toThrow()

    const matA = new THREE.MeshBasicMaterial()
    const matB = new THREE.MeshBasicMaterial()
    const spyA = vi.spyOn(matA, 'dispose')
    const spyB = vi.spyOn(matB, 'dispose')
    disposeMaterial([matA, matB])
    expect(spyA).toHaveBeenCalledTimes(1)
    expect(spyB).toHaveBeenCalledTimes(1)

    const sharedGeo = new THREE.BoxGeometry()
    sharedGeo.userData.shared = true
    const sharedGeoSpy = vi.spyOn(sharedGeo, 'dispose')
    const mat = new THREE.MeshBasicMaterial()
    const matSpy = vi.spyOn(mat, 'dispose')
    const mesh = new THREE.Mesh(sharedGeo, mat)

    disposeRenderable(mesh, true)
    expect(sharedGeoSpy).not.toHaveBeenCalled()
    expect(matSpy).toHaveBeenCalledTimes(1)

    disposeRenderable(mesh, false)
    expect(sharedGeoSpy).toHaveBeenCalledTimes(1)
  })

  it('disposes velocity vector group while preserving shared geometries, materials, and textures', () => {
    const group = new THREE.Group()

    const sharedGeo = new THREE.BoxGeometry()
    sharedGeo.userData.shared = true
    const sharedGeoSpy = vi.spyOn(sharedGeo, 'dispose')
    const sharedMat = new THREE.MeshBasicMaterial()
    sharedMat.userData.shared = true
    const sharedMatSpy = vi.spyOn(sharedMat, 'dispose')
    group.add(new THREE.Mesh(sharedGeo, sharedMat))

    const ownGeo = new THREE.BoxGeometry()
    const ownGeoSpy = vi.spyOn(ownGeo, 'dispose')
    const ownTex = new THREE.Texture()
    const ownTexSpy = vi.spyOn(ownTex, 'dispose')
    const sharedTex = new THREE.Texture()
    sharedTex.userData.shared = true
    const sharedTexSpy = vi.spyOn(sharedTex, 'dispose')
    const ownMat1 = new THREE.MeshBasicMaterial({ map: ownTex })
    const ownMat2 = new THREE.MeshBasicMaterial({ map: sharedTex })
    const ownMat1Spy = vi.spyOn(ownMat1, 'dispose')
    const ownMat2Spy = vi.spyOn(ownMat2, 'dispose')
    group.add(new THREE.Mesh(ownGeo, [ownMat1, ownMat2]))

    // Group with no material node is safely skipped
    group.add(new THREE.Group())

    disposeVelocityVectorGroup(group)

    expect(sharedGeoSpy).not.toHaveBeenCalled()
    expect(sharedMatSpy).not.toHaveBeenCalled()
    expect(ownGeoSpy).toHaveBeenCalledTimes(1)
    expect(ownTexSpy).toHaveBeenCalledTimes(1)
    expect(sharedTexSpy).not.toHaveBeenCalled()
    expect(ownMat1Spy).toHaveBeenCalledTimes(1)
    expect(ownMat2Spy).toHaveBeenCalledTimes(1)

    sharedGeo.dispose()
    sharedMat.dispose()
    sharedTex.dispose()
  })

  it('disposes all celestial resources without double-disposing Sun shaderMaterial, invalidates LineBatcher, and nulls references', () => {
    const parent = new THREE.Group()
    const orbitGroup = new THREE.Group()
    const tiltGroup = new THREE.Group()
    orbitGroup.add(tiltGroup)
    parent.add(orbitGroup)

    const lowGeo = new THREE.SphereGeometry(1, 8, 8)
    const highGeo = new THREE.SphereGeometry(1, 16, 16)
    const lowGeoSpy = vi.spyOn(lowGeo, 'dispose')
    const highGeoSpy = vi.spyOn(highGeo, 'dispose')

    const sunShaderMat = new THREE.ShaderMaterial()
    const sunShaderSpy = vi.spyOn(sunShaderMat, 'dispose')
    const mesh = new THREE.Mesh(lowGeo, sunShaderMat)

    const atmoGeo = new THREE.SphereGeometry(1, 8, 8)
    atmoGeo.userData.shared = true
    const atmoGeoSpy = vi.spyOn(atmoGeo, 'dispose')
    const atmosphereMesh = new THREE.Mesh(atmoGeo, new THREE.MeshBasicMaterial())

    const cloudMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1, 8, 8),
      new THREE.MeshBasicMaterial(),
    )
    const coronaMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1, 8, 8),
      new THREE.MeshBasicMaterial(),
    )
    const ringMesh = new THREE.Mesh(new THREE.RingGeometry(2, 3, 8), new THREE.MeshBasicMaterial())
    const auroraMat = new THREE.ShaderMaterial()
    const auroraNorth = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 8), auroraMat)
    const auroraSouth = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 8), auroraMat)
    const meteorParticles = new THREE.LineSegments(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial(),
    )
    const trailLine = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial())
    const orbitLine = new THREE.LineLoop(new THREE.BufferGeometry(), new THREE.LineBasicMaterial())
    parent.add(trailLine, orbitLine)

    const axesHelper = new THREE.AxesHelper(2)
    const labelTex = new THREE.Texture()
    const labelTexSpy = vi.spyOn(labelTex, 'dispose')
    const labelSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTex }))
    const moonDispose = vi.fn()
    const invalidateSpy = vi.spyOn(LineBatcher, 'invalidateTopology')

    const target: DisposableCelestialTarget = {
      auroraMeshNorth: auroraNorth,
      auroraMeshSouth: auroraSouth,
      auroraMaterial: auroraMat,
      velocityVectorGroup: new THREE.Group(),
      velocityArrowMesh: new THREE.Mesh(),
      velocityPulseChevron: new THREE.Mesh(),
      velocityLabelSprite: new THREE.Sprite(),
      moons: [{ dispose: moonDispose }],
      mesh,
      cloudMesh,
      atmosphereMesh,
      coronaMesh,
      ringMeshes: [ringMesh],
      meteorParticles,
      meteorVelocities: [new THREE.Vector3(1, 0, 0)],
      trailLine,
      trailPositions: [new THREE.Vector3(1, 2, 3)],
      orbitLine,
      axesHelper,
      labelSprite,
      shaderMaterial: sunShaderMat,
      orbitGroup,
      tiltGroup,
    }

    disposeCelestialResources(target, highGeo, lowGeo)

    expect(moonDispose).toHaveBeenCalledTimes(1)
    expect(lowGeoSpy).toHaveBeenCalledTimes(1)
    expect(highGeoSpy).toHaveBeenCalledTimes(1)
    expect(atmoGeoSpy).not.toHaveBeenCalled()
    // Sun shaderMaterial === mesh.material must only be disposed once!
    expect(sunShaderSpy).toHaveBeenCalledTimes(1)
    expect(labelTexSpy).toHaveBeenCalledTimes(1)
    expect(invalidateSpy).toHaveBeenCalledTimes(1)
    expect(parent.children).toHaveLength(0)

    expect(target.mesh).toBeNull()
    expect(target.cloudMesh).toBeUndefined()
    expect(target.atmosphereMesh).toBeUndefined()
    expect(target.coronaMesh).toBeUndefined()
    expect(target.meteorParticles).toBeNull()
    expect(target.meteorVelocities).toHaveLength(0)
    expect(target.trailLine).toBeNull()
    expect(target.trailPositions).toHaveLength(0)
    expect(target.orbitLine).toBeNull()
    expect(target.axesHelper).toBeNull()
    expect(target.labelSprite).toBeNull()
    expect(target.shaderMaterial).toBeUndefined()

    // Second disposal is completely safe and does not call invalidateTopology again
    invalidateSpy.mockClear()
    expect(() => disposeCelestialResources(target, null, null)).not.toThrow()
    expect(invalidateSpy).not.toHaveBeenCalled()

    // Distinct shaderMaterial (different from mesh.material) is disposed too
    const distinctShader = new THREE.ShaderMaterial()
    const distinctSpy = vi.spyOn(distinctShader, 'dispose')
    target.shaderMaterial = distinctShader
    disposeCelestialResources(target, null, null)
    expect(distinctSpy).toHaveBeenCalledTimes(1)

    atmoGeo.dispose()
  })
})
