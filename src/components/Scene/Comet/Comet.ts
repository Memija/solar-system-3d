import * as THREE from 'three'

import type { CometData } from '../../../types'
import { solveKepler } from '../../../utils/astronomy/math-utils'
import { LineBatcher, markLineBatchable } from '../../../utils/rendering/line-batcher'
import { isMobileTextureViewport } from '../../../utils/textures/texture-device'
import {
  createComaMaterial,
  createTailMaterial,
  getOrCreateSharedComaGeometry,
  getOrCreateSharedTailAttributes,
} from './CometShaders'

const TWO_PI = Math.PI * 2
const DEG_TO_RAD = Math.PI / 180
const AU_SCENE_UNITS = 130
const SCHEMATIC_AU_DIVISOR = 13
const REALISTIC_RADIUS_SCALE = 0.005536
const SPEED_MULTIPLIER = 0.5
const ORBIT_SEGMENTS = 256
const TAIL_BOUNDING_RADIUS = 120
const LOD_NEAR_DIST_SQ = 220 * 220
const LOD_MID_DIST_SQ = 500 * 500
const Y_AXIS = new THREE.Vector3(0, 1, 0)

function disposeMaterial(material: THREE.Material | THREE.Material[] | null | undefined): void {
  if (!material) {
    return
  }
  if (Array.isArray(material)) {
    material.forEach((m) => m.dispose())
  } else {
    material.dispose()
  }
}

export class Comet {
  data: CometData
  parent: THREE.Object3D
  mesh: THREE.Mesh
  orbitLine: THREE.LineLoop | null
  orbitGroup: THREE.Group
  baseGroup: THREE.Group
  angle: number
  tailParticles: THREE.Points | null

  a: number
  e: number
  b: number
  realisticDistances: boolean = false
  maxTailParticles: number = 0
  private baseVisualRadius: number = 0.6
  private lastComputedAngle: number = NaN
  private lastComputedRealistic: boolean = false
  private static readonly _tempDir = new THREE.Vector3()
  private static readonly _tempLateral = new THREE.Vector3()
  private static readonly _tempWorldPos = new THREE.Vector3()

  constructor(data: CometData, parent: THREE.Object3D) {
    this.data = data
    this.parent = parent
    this.orbitLine = null
    this.angle = this.data.baseLongitude ?? 0
    this.baseGroup = new THREE.Group()
    this.orbitGroup = new THREE.Group()
    this.tailParticles = null

    this.a = this.data.semiMajorAxis
    this.e = this.data.eccentricity
    this.b = this.a * Math.sqrt(Math.max(0, 1 - this.e * this.e))
    this.mesh = new THREE.Mesh()

    this.init()
  }

  init(): void {
    this.parent.add(this.baseGroup)

    const innerEuler = new THREE.Euler(
      this.data.inclination * DEG_TO_RAD,
      this.data.argumentOfPeriapsis * DEG_TO_RAD,
      0,
      'XYZ',
    )
    const qInner = new THREE.Quaternion().setFromEuler(innerEuler)
    const ascNodeRad = (this.data.longitudeOfAscendingNode ?? 0) * DEG_TO_RAD
    const qNode = new THREE.Quaternion().setFromAxisAngle(Y_AXIS, ascNodeRad)
    this.baseGroup.quaternion.multiplyQuaternions(qNode, qInner)
    this.baseGroup.matrixAutoUpdate = false
    this.baseGroup.updateMatrix?.()
    this.baseGroup.add(this.orbitGroup)

    this.baseVisualRadius = Math.max(this.data.radius * 3.0, 0.6)
    this.mesh = new THREE.Mesh(getOrCreateSharedComaGeometry(), createComaMaterial(this.data.color))
    this.mesh.scale.setScalar(this.baseVisualRadius)
    this.mesh.renderOrder = 1
    this.orbitGroup.add(this.mesh)

    this.createTail()
    this.createOrbit()
  }

  createTail(): void {
    const sharedAttrs = getOrCreateSharedTailAttributes(isMobileTextureViewport())
    this.maxTailParticles = sharedAttrs.count

    const geometry = new THREE.BufferGeometry()
    geometry.userData.sharedAttributes = true
    geometry.setAttribute('position', sharedAttrs.position)
    geometry.setAttribute('lifetime', sharedAttrs.lifetime)
    geometry.setAttribute('tailKind', sharedAttrs.tailKind)
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), TAIL_BOUNDING_RADIUS)

    this.tailParticles = new THREE.Points(geometry, createTailMaterial(this.data.radius))
    this.tailParticles.renderOrder = 1
    this.orbitGroup.add(this.tailParticles)
  }

  rebuildOrbit(realistic: boolean, sizeRatio: number = 1.0): void {
    this.realisticDistances = realistic
    this.lastComputedAngle = NaN

    const displayRadius = this.data.displayRadius ?? this.data.radius
    const realisticRadius = displayRadius * REALISTIC_RADIUS_SCALE * sizeRatio
    const safeRadius = Math.max(this.data.radius, 1e-6)
    const comaScale = realistic ? Math.max(realisticRadius / safeRadius, 0.12 * sizeRatio) : 1.0
    const tailScale = realistic ? Math.max(comaScale, 0.35 * sizeRatio) : 1.0
    this.mesh.scale.setScalar(this.baseVisualRadius * comaScale)
    if (this.tailParticles) {
      this.tailParticles.scale.setScalar(tailScale)
    }

    const prevOrbitVisible = this.orbitLine ? this.orbitLine.visible : true
    if (this.orbitLine) {
      this.baseGroup.remove(this.orbitLine)
      this.orbitLine.geometry.dispose()
      disposeMaterial(this.orbitLine.material)
      this.orbitLine = null
    }

    const distanceAU = this.data.distanceAU || this.data.semiMajorAxis / SCHEMATIC_AU_DIVISOR
    this.a = this.realisticDistances ? distanceAU * AU_SCENE_UNITS : this.data.semiMajorAxis
    this.e = this.data.eccentricity
    this.b = this.a * Math.sqrt(Math.max(0, 1 - this.e * this.e))

    this.createOrbit()
    this.toggleOrbit(prevOrbitVisible)
  }

  createOrbit(): void {
    const geometry = new THREE.BufferGeometry()
    const vertices = new Float32Array(ORBIT_SEGMENTS * 3)

    for (let i = 0; i < ORBIT_SEGMENTS; i++) {
      const E = (i / ORBIT_SEGMENTS) * TWO_PI
      const idx = i * 3
      vertices[idx] = this.a * (Math.cos(E) - this.e)
      vertices[idx + 1] = 0
      vertices[idx + 2] = -this.b * Math.sin(E)
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(vertices, 3))
    const material = new THREE.LineBasicMaterial({
      color: 0x88bbff,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    })

    this.orbitLine = new THREE.LineLoop(geometry, material)
    this.orbitLine.matrixAutoUpdate = false
    this.orbitLine.updateMatrix?.()
    markLineBatchable(this.orbitLine)
    this.baseGroup.add(this.orbitLine)
  }

  update(deltaTime: number, simTimePassed?: number, rawDelta?: number): void {
    const speed = this.data.period !== 0 ? (1 / this.data.period) * SPEED_MULTIPLIER : 0

    if (simTimePassed !== undefined) {
      const baseAngle = this.data.baseLongitude || 0
      this.angle = (((baseAngle + speed * simTimePassed) % TWO_PI) + TWO_PI) % TWO_PI
    } else {
      this.angle = (((this.angle + speed * deltaTime) % TWO_PI) + TWO_PI) % TWO_PI
    }

    const needsKeplerUpdate =
      this.realisticDistances !== this.lastComputedRealistic ||
      !(Math.abs(this.angle - this.lastComputedAngle) < 1e-7)

    if (needsKeplerUpdate) {
      this.lastComputedAngle = this.angle
      this.lastComputedRealistic = this.realisticDistances

      const E = solveKepler(this.angle, this.e)
      const x = this.a * (Math.cos(E) - this.e)
      const z = -this.b * Math.sin(E)
      this.orbitGroup.position.set(x, 0, z)

      if (this.tailParticles) {
        const material = this.tailParticles.material as THREE.ShaderMaterial
        const dist = Math.hypot(x, z)
        if (dist > 1e-5) {
          Comet._tempDir.set(x / dist, 0, z / dist)
        } else {
          Comet._tempDir.set(1, 0, 0)
        }
        material.uniforms.sunDirection.value.copy(Comet._tempDir)

        Comet._tempLateral.set(this.a * Math.sin(E), 0, this.b * Math.cos(E))
        if (Comet._tempLateral.lengthSq() > 1e-6) {
          Comet._tempLateral.normalize()
        } else {
          Comet._tempLateral.set(0, 0, 1)
        }
        if (material.uniforms.orbitLateral) {
          material.uniforms.orbitLateral.value.copy(Comet._tempLateral)
        }

        const perihelion = this.a * (1 - this.e)
        const fadeSpan = Math.max(this.a * 2.5, 1e-6)
        material.uniforms.tailVisibility.value = Math.min(
          1,
          Math.max(0.15, 1 - (dist - perihelion) / fadeSpan),
        )
      }
    }

    if (this.tailParticles) {
      const material = this.tailParticles.material as THREE.ShaderMaterial
      const flowDelta = rawDelta !== undefined && rawDelta > 0 ? rawDelta * 1.15 : deltaTime
      material.uniforms.time.value += flowDelta
    }
  }

  updateLOD(cameraWorldPos: THREE.Vector3, isFocused: boolean = false): void {
    if (!this.tailParticles || this.maxTailParticles <= 0) {
      return
    }
    this.orbitGroup.getWorldPosition(Comet._tempWorldPos)
    const distSq = cameraWorldPos.distanceToSquared(Comet._tempWorldPos)
    let activeCount: number
    if (isFocused || distSq <= LOD_NEAR_DIST_SQ) {
      activeCount = this.maxTailParticles
    } else if (distSq <= LOD_MID_DIST_SQ) {
      activeCount = Math.floor(this.maxTailParticles * 0.45)
    } else {
      activeCount = Math.floor(this.maxTailParticles * 0.22)
    }
    if (this.tailParticles.geometry.drawRange.count !== activeCount) {
      this.tailParticles.geometry.setDrawRange(0, activeCount)
    }
  }

  toggleOrbit(visible: boolean): void {
    if (this.orbitLine) {
      this.orbitLine.visible = visible
    }
  }

  dispose(): void {
    if (this.mesh) {
      if (!this.mesh.geometry?.userData?.shared) {
        this.mesh.geometry?.dispose()
      }
      disposeMaterial(this.mesh.material)
    }

    if (this.tailParticles) {
      const tailGeo = this.tailParticles.geometry
      if (tailGeo?.userData?.sharedAttributes) {
        tailGeo.deleteAttribute('position')
        tailGeo.deleteAttribute('lifetime')
        tailGeo.deleteAttribute('tailKind')
      }
      tailGeo?.dispose()
      disposeMaterial(this.tailParticles.material)
      this.orbitGroup.remove(this.tailParticles)
      this.tailParticles = null
    }

    if (this.orbitLine) {
      this.baseGroup.remove(this.orbitLine)
      this.orbitLine.geometry?.dispose()
      disposeMaterial(this.orbitLine.material)
      this.orbitLine = null
      LineBatcher.invalidateTopology()
    }

    this.orbitGroup.parent?.remove(this.orbitGroup)
    this.baseGroup.parent?.remove(this.baseGroup)
  }
}
