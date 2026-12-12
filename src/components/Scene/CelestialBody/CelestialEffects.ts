import * as THREE from 'three'

import type { CelestialBodyData, MoonData, OrbitalBasis } from '../../../types'
import { computeKeplerianOrbitPoint } from '../../../utils/astronomy/math-utils'
import { markLineBatchable } from '../../../utils/rendering/line-batcher'
import { AU_SCENE_SCALE } from './CelestialOrbitalMath'

const MAX_TRAIL_LENGTH = 100
const METEOR_PARTICLE_COUNT = 200

const tempLocalPos = new THREE.Vector3()
const tempMeteorDir = new THREE.Vector3()

interface DisposableRenderable extends THREE.Object3D {
  geometry?: THREE.BufferGeometry
  material?: THREE.Material | THREE.Material[]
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
  trailLine: THREE.Line | null
  orbitLine: THREE.LineLoop | null
  axesHelper: THREE.AxesHelper | null
  labelSprite: THREE.Sprite | null
  shaderMaterial?: THREE.ShaderMaterial
  orbitGroup: THREE.Group
  tiltGroup: THREE.Group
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
  if (body.mesh) {
    disposeRenderable(body.mesh)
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
  disposeRenderable(body.atmosphereMesh, true)
  if (body.coronaMesh) {
    disposeRenderable(body.coronaMesh)
    body.coronaMesh = undefined
  }

  body.ringMeshes.forEach((ring) => disposeRenderable(ring))
  body.ringMeshes = []

  disposeRenderable(body.meteorParticles)
  disposeRenderable(body.trailLine)
  disposeRenderable(body.orbitLine)
  disposeRenderable(body.axesHelper)

  if (body.labelSprite) {
    if (body.labelSprite.material?.map && !body.labelSprite.material.map.userData?.shared) {
      body.labelSprite.material.map.dispose()
    }
    disposeMaterial(body.labelSprite.material)
  }

  if (body.shaderMaterial) {
    body.shaderMaterial.dispose()
  }

  if (body.trailLine?.parent) {
    body.trailLine.parent.remove(body.trailLine)
  }
  if (body.orbitLine?.parent) {
    body.orbitLine.parent.remove(body.orbitLine)
  }
  if (body.orbitGroup.parent) {
    body.orbitGroup.parent.remove(body.orbitGroup)
  }
  if (body.tiltGroup.parent) {
    body.tiltGroup.parent.remove(body.tiltGroup)
  }
}

export interface OrbitLineOptions {
  data: CelestialBodyData | MoonData
  realisticDistances: boolean
  isMoon: boolean
  orbitalBasis: OrbitalBasis
  visible: boolean
}

export function createOrbitLine(options: OrbitLineOptions): THREE.LineLoop | null {
  const { data, realisticDistances, isMoon, orbitalBasis, visible } = options
  if (data.distance === 0) {
    return null
  }

  const isDwarf = 'isDwarfPlanet' in data && Boolean(data.isDwarfPlanet)
  const segments = isMoon ? 64 : isDwarf ? 160 : 256
  const geometry = new THREE.BufferGeometry()
  const vertices = new Float32Array((segments + 1) * 3)

  const a = realisticDistances && data.distanceAU ? data.distanceAU * AU_SCENE_SCALE : data.distance
  const e = realisticDistances && data.eccentricity ? data.eccentricity : 0
  const inc = data.inclination ?? 0
  const varpi = data.longitudeOfPerihelion ?? 0
  const bigOmega = data.longitudeOfAscendingNode ?? 0

  const orbitOptions = {
    inclinationDeg: inc,
    longitudeOfPerihelionDeg: varpi,
    longitudeOfAscendingNodeDeg: bigOmega,
    precomputedBasis: orbitalBasis,
  }
  const orbitPoint = { x: 0, y: 0, z: 0 }

  for (let i = 0; i <= segments; i++) {
    const E = (i / segments) * Math.PI * 2
    computeKeplerianOrbitPoint(E, a, e, orbitOptions, orbitPoint)
    const idx = i * 3
    vertices[idx] = orbitPoint.x
    vertices[idx + 1] = orbitPoint.y
    vertices[idx + 2] = orbitPoint.z
  }

  geometry.setAttribute('position', new THREE.BufferAttribute(vertices, 3))
  const material = new THREE.LineBasicMaterial({
    color: data.color || 0x38bdf8,
    transparent: true,
    opacity: 0.35,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })

  const orbitLine = new THREE.LineLoop(geometry, material)
  orbitLine.visible = visible
  orbitLine.matrixAutoUpdate = false
  orbitLine.updateMatrix?.()
  markLineBatchable(orbitLine)
  return orbitLine
}

export function createTrailLine(
  data: CelestialBodyData | MoonData,
  visible: boolean,
): THREE.Line | null {
  if (data.distance === 0) {
    return null
  }

  const geometry = new THREE.BufferGeometry()
  const positions = new Float32Array(MAX_TRAIL_LENGTH * 3)
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))

  const material = new THREE.LineBasicMaterial({
    color: data.color || 0xffffff,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  })

  const trailLine = new THREE.Line(geometry, material)
  trailLine.visible = visible
  trailLine.frustumCulled = false
  markLineBatchable(trailLine)
  return trailLine
}

export function updateTrailLine(
  trailLine: THREE.Line,
  trailPositions: THREE.Vector3[],
  orbitGroupPosition: THREE.Vector3,
  realisticDistances: boolean,
): void {
  // orbitGroup is a direct child of parent, so its local position in parent space is orbitGroupPosition
  tempLocalPos.copy(orbitGroupPosition)

  // Only add a point if we've moved a certain distance to avoid too many points when slow
  const minStep = realisticDistances ? 0.002 : 0.01
  const shouldAppend =
    trailPositions.length === 0 ||
    tempLocalPos.distanceTo(trailPositions[trailPositions.length - 1]) > minStep
  if (!shouldAppend) {
    return
  }

  if (trailPositions.length >= MAX_TRAIL_LENGTH) {
    // Recycle oldest Vector3 instance to eliminate per-frame GC churn
    const recycled = trailPositions.shift()!
    recycled.copy(tempLocalPos)
    trailPositions.push(recycled)
  } else {
    trailPositions.push(tempLocalPos.clone())
  }

  const positions = trailLine.geometry.attributes.position.array as Float32Array
  for (let i = 0; i < trailPositions.length; i++) {
    positions[i * 3] = trailPositions[i].x
    positions[i * 3 + 1] = trailPositions[i].y
    positions[i * 3 + 2] = trailPositions[i].z
  }

  trailLine.geometry.setDrawRange(0, trailPositions.length)
  trailLine.geometry.attributes.position.needsUpdate = true
}

export function clearTrailLine(
  trailLine: THREE.Line | null,
  trailPositions: THREE.Vector3[],
): void {
  trailPositions.length = 0
  if (!trailLine) {
    return
  }
  trailLine.geometry.setDrawRange(0, 0)
  if (trailLine.geometry.attributes.position) {
    trailLine.geometry.attributes.position.needsUpdate = true
  }
}

export function resetMeteorParticle(
  index: number,
  radius: number,
  positions: Float32Array,
  colors: Float32Array,
  meteorVelocities: THREE.Vector3[],
): void {
  // Spawn distance: 1.5 to 3 times Earth's radius
  const spawnDist = radius * (1.5 + THREE.MathUtils.seededRandom() * 1.5)

  // Random direction from center
  const theta = THREE.MathUtils.seededRandom() * Math.PI * 2
  const phi = Math.acos(THREE.MathUtils.seededRandom() * 2 - 1)

  const x = spawnDist * Math.sin(phi) * Math.cos(theta)
  const y = spawnDist * Math.sin(phi) * Math.sin(theta)
  const z = spawnDist * Math.cos(phi)

  // Initial position
  const i6 = index * 6
  positions[i6] = x
  positions[i6 + 1] = y
  positions[i6 + 2] = z

  // Velocity (towards the planet center + some randomness)
  const dir = tempMeteorDir.set(x, y, z).normalize().negate()
  dir.x += (THREE.MathUtils.seededRandom() - 0.5) * 0.5
  dir.y += (THREE.MathUtils.seededRandom() - 0.5) * 0.5
  dir.z += (THREE.MathUtils.seededRandom() - 0.5) * 0.5
  dir.normalize()

  // Speed: 2 to 5
  const speed = 2 + THREE.MathUtils.seededRandom() * 3
  meteorVelocities[index].copy(dir.multiplyScalar(speed))

  // Tail position (initially same as head)
  positions[i6 + 3] = x
  positions[i6 + 4] = y
  positions[i6 + 5] = z

  // Colors: Head is bright white/yellow, Tail is fading orange/red
  colors[i6] = 1
  colors[i6 + 1] = 1
  colors[i6 + 2] = 0.8
  colors[i6 + 3] = 1
  colors[i6 + 4] = 0.4
  colors[i6 + 5] = 0
}

export function createMeteorSystem(
  radius: number,
  meteorVelocities: THREE.Vector3[],
  visible: boolean,
): THREE.LineSegments {
  const geometry = new THREE.BufferGeometry()
  const positions = new Float32Array(METEOR_PARTICLE_COUNT * 6)
  const colors = new Float32Array(METEOR_PARTICLE_COUNT * 6)

  for (let i = 0; i < METEOR_PARTICLE_COUNT; i++) {
    meteorVelocities.push(new THREE.Vector3())
    resetMeteorParticle(i, radius, positions, colors, meteorVelocities)
  }

  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))

  const material = new THREE.LineBasicMaterial({
    vertexColors: true,
    blending: THREE.AdditiveBlending,
    transparent: true,
    opacity: 0.8,
  })

  const meteorParticles = new THREE.LineSegments(geometry, material)
  meteorParticles.visible = visible
  return meteorParticles
}

export function updateMeteorSystem(
  meteorParticles: THREE.LineSegments,
  meteorVelocities: THREE.Vector3[],
  radius: number,
  deltaTime: number,
  rawDelta?: number,
): void {
  const effectiveStep = rawDelta !== undefined && rawDelta > 0 ? rawDelta : deltaTime
  if (effectiveStep <= 0) {
    return
  }

  const positions = meteorParticles.geometry.attributes.position.array as Float32Array
  const colors = meteorParticles.geometry.attributes.color.array as Float32Array
  const innerSq = radius * radius * 1.05
  const outerSq = radius * radius * 25
  let anyReset = false

  for (let i = 0; i < meteorVelocities.length; i++) {
    const i6 = i * 6
    const hx = positions[i6]
    const hy = positions[i6 + 1]
    const hz = positions[i6 + 2]

    const vel = meteorVelocities[i]
    const nx = hx + vel.x * effectiveStep * 10
    const ny = hy + vel.y * effectiveStep * 10
    const nz = hz + vel.z * effectiveStep * 10

    // Tail becomes old head, head moves forward
    positions[i6 + 3] = hx
    positions[i6 + 4] = hy
    positions[i6 + 5] = hz
    positions[i6] = nx
    positions[i6 + 1] = ny
    positions[i6 + 2] = nz

    const distSq = nx * nx + ny * ny + nz * nz
    if (distSq < innerSq || distSq > outerSq) {
      resetMeteorParticle(i, radius, positions, colors, meteorVelocities)
      anyReset = true
    }
  }

  meteorParticles.geometry.attributes.position.needsUpdate = true
  if (anyReset) {
    meteorParticles.geometry.attributes.color.needsUpdate = true
  }
}
