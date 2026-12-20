import type * as THREE from 'three'

import { LineBatcher } from '../../../../utils/rendering/line-batcher'

export interface DisposableRenderable extends THREE.Object3D {
  geometry?: THREE.BufferGeometry
  material?: THREE.Material | THREE.Material[]
}

export interface DisposableCelestialTarget {
  auroraMeshNorth: THREE.Mesh | null
  auroraMeshSouth: THREE.Mesh | null
  auroraMaterial: THREE.ShaderMaterial | null
  velocityVectorGroup: THREE.Group | null
  velocityArrowMesh: THREE.Mesh | null
  velocityPulseChevron: THREE.Mesh | null
  velocityLabelSprite: THREE.Sprite | null
  moons: Array<{ dispose(): void }>
  mesh: THREE.Mesh | null
  cloudMesh?: THREE.Mesh
  atmosphereMesh?: THREE.Mesh
  coronaMesh?: THREE.Mesh
  ringMeshes: THREE.Mesh[]
  meteorParticles: THREE.LineSegments | null
  meteorVelocities: THREE.Vector3[]
  trailLine: THREE.Line | null
  trailPositions: THREE.Vector3[]
  orbitLine: THREE.LineLoop | null
  axesHelper: THREE.AxesHelper | null
  labelSprite: THREE.Sprite | null
  shaderMaterial?: THREE.ShaderMaterial
  orbitGroup: THREE.Group
  tiltGroup: THREE.Group
}

export function disposeMaterial(
  material: THREE.Material | THREE.Material[] | null | undefined,
): void {
  if (!material) {
    return
  }
  if (Array.isArray(material)) {
    material.forEach((m) => m.dispose())
  } else {
    material.dispose()
  }
}

export function disposeRenderable(
  object: DisposableRenderable | null | undefined,
  respectSharedGeometry: boolean = false,
): void {
  if (!object) {
    return
  }
  if (object.geometry && (!respectSharedGeometry || !object.geometry.userData?.shared)) {
    object.geometry.dispose()
  }
  disposeMaterial(object.material)
}

export function disposeVelocityVectorGroup(group: THREE.Group): void {
  group.traverse((child) => {
    const renderable = child as DisposableRenderable
    if (renderable.geometry && !renderable.geometry.userData?.shared) {
      renderable.geometry.dispose()
    }
    const mat = renderable.material
    if (!mat) {
      return
    }
    const materials = Array.isArray(mat) ? mat : [mat]
    for (const item of materials) {
      if (item.userData?.shared) {
        continue
      }
      const textured = item as THREE.Material & { map?: THREE.Texture | null }
      if (textured.map && !textured.map.userData?.shared) {
        textured.map.dispose()
      }
      item.dispose()
    }
  })
}

export function disposeCelestialResources(
  body: DisposableCelestialTarget,
  highGeometry: THREE.BufferGeometry | null,
  lowGeometry: THREE.BufferGeometry | null,
): void {
  if (body.auroraMeshNorth) {
    body.auroraMeshNorth.geometry.dispose()
    body.auroraMeshNorth = null
  }
  if (body.auroraMeshSouth) {
    body.auroraMeshSouth.geometry.dispose()
    body.auroraMeshSouth = null
  }
  if (body.auroraMaterial) {
    body.auroraMaterial.dispose()
    body.auroraMaterial = null
  }
  if (body.velocityVectorGroup) {
    disposeVelocityVectorGroup(body.velocityVectorGroup)
    body.velocityVectorGroup = null
  }
  body.velocityArrowMesh = null
  body.velocityPulseChevron = null
  body.velocityLabelSprite = null

  body.moons.forEach((moon) => moon.dispose())
  body.moons = []

  const activeMeshGeom = body.mesh?.geometry
  const activeMeshMat = body.mesh?.material
  if (body.mesh) {
    disposeRenderable(body.mesh)
    body.mesh = null
  }
  if (highGeometry && highGeometry !== activeMeshGeom) {
    highGeometry.dispose()
  }
  if (lowGeometry && lowGeometry !== activeMeshGeom) {
    lowGeometry.dispose()
  }

  if (body.cloudMesh) {
    disposeRenderable(body.cloudMesh)
    body.cloudMesh = undefined
  }
  if (body.atmosphereMesh) {
    disposeRenderable(body.atmosphereMesh, true)
    body.atmosphereMesh = undefined
  }
  if (body.coronaMesh) {
    disposeRenderable(body.coronaMesh)
    body.coronaMesh = undefined
  }

  body.ringMeshes.forEach((ring) => disposeRenderable(ring))
  body.ringMeshes = []

  if (body.meteorParticles) {
    disposeRenderable(body.meteorParticles)
    body.meteorParticles = null
  }
  body.meteorVelocities.length = 0

  const hadBatchedLines = Boolean(body.trailLine || body.orbitLine)
  if (body.trailLine) {
    disposeRenderable(body.trailLine)
    body.trailLine.parent?.remove(body.trailLine)
    body.trailLine = null
  }
  body.trailPositions.length = 0

  if (body.orbitLine) {
    disposeRenderable(body.orbitLine)
    body.orbitLine.parent?.remove(body.orbitLine)
    body.orbitLine = null
  }
  if (hadBatchedLines) {
    LineBatcher.invalidateTopology()
  }

  if (body.axesHelper) {
    disposeRenderable(body.axesHelper)
    body.axesHelper = null
  }

  if (body.labelSprite) {
    if (body.labelSprite.material?.map && !body.labelSprite.material.map.userData?.shared) {
      body.labelSprite.material.map.dispose()
    }
    disposeMaterial(body.labelSprite.material)
    body.labelSprite = null
  }

  if (body.shaderMaterial) {
    if (body.shaderMaterial !== activeMeshMat) {
      body.shaderMaterial.dispose()
    }
    body.shaderMaterial = undefined
  }

  body.orbitGroup.parent?.remove(body.orbitGroup)
  body.tiltGroup.parent?.remove(body.tiltGroup)
}
