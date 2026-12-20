import * as THREE from 'three'

import { i18n } from '../../../../i18n'
import type { CelestialBodyData, KeplerianState, MoonData } from '../../../../types'
import { getSharedVelArrowGeo, getSharedVelPulseGeo } from '../geometry/CelestialGeometry'

const KNOWN_ORBITAL_SPEEDS: Record<string, number> = {
  Mercury: 47.4,
  Venus: 35.0,
  Earth: 29.8,
  Mars: 24.1,
  Jupiter: 13.1,
  Saturn: 9.7,
  Uranus: 6.8,
  Neptune: 5.4,
  Pluto: 4.7,
  Ceres: 17.9,
  Haumea: 4.5,
  Makemake: 4.4,
  Eris: 3.4,
  Moon: 1.0,
  Io: 17.3,
  Europa: 13.7,
  Ganymede: 10.9,
  Callisto: 8.2,
  Titan: 5.6,
  Triton: 4.4,
  Charon: 0.2,
}

const tempTangent = new THREE.Vector3()
const unitZ = new THREE.Vector3(0, 0, 1)

let sharedPlaceholderSpriteTex: THREE.CanvasTexture | null = null
let sharedVelHeadMat: THREE.MeshBasicMaterial | null = null
let sharedVelPulseMat: THREE.MeshBasicMaterial | null = null
let velocityPulseTimer = 0
let velocityPulseCycle = 0

function replaceSpriteTexture(sprite: THREE.Sprite, nextTexture: THREE.CanvasTexture): void {
  const prevMap = sprite.material.map
  if (prevMap && !prevMap.userData?.shared) {
    prevMap.dispose()
  }
  sprite.material.map = nextTexture
  sprite.material.needsUpdate = true
}

export function getSharedPlaceholderSpriteTex(): THREE.CanvasTexture {
  if (!sharedPlaceholderSpriteTex) {
    const canvas = document.createElement('canvas')
    canvas.width = 2
    canvas.height = 2
    const tex = new THREE.CanvasTexture(canvas)
    tex.userData = { shared: true }
    sharedPlaceholderSpriteTex = tex
  }
  return sharedPlaceholderSpriteTex
}

/**
 * Advance the shared velocity-arrow pulse animation. Call once per frame (not per body) with the
 * real-time delta; paused simulations pass 0 so the chevrons freeze like before.
 */
export function advanceVelocityPulse(rawDelta: number): void {
  if (!(rawDelta > 0)) {
    return
  }
  velocityPulseTimer += rawDelta * 2.5
  velocityPulseCycle = velocityPulseTimer % 1.0
  if (sharedVelPulseMat) {
    sharedVelPulseMat.opacity = Math.sin(velocityPulseCycle * Math.PI) * 0.9
  }
}

export function getVelocityPulseCycle(): number {
  return velocityPulseCycle
}

export function disposeSharedCelestialVisuals(): void {
  sharedPlaceholderSpriteTex?.dispose()
  sharedVelHeadMat?.dispose()
  sharedVelPulseMat?.dispose()
  sharedPlaceholderSpriteTex = null
  sharedVelHeadMat = null
  sharedVelPulseMat = null
  velocityPulseTimer = 0
  velocityPulseCycle = 0
}

export function getOrbitalSpeed(data: CelestialBodyData | MoonData): number {
  if (KNOWN_ORBITAL_SPEEDS[data.name] !== undefined) {
    return KNOWN_ORBITAL_SPEEDS[data.name]
  }
  if (data.distance > 0 && data.period > 0) {
    const speed = 29.8 / Math.sqrt(Math.max(0.1, data.distance))
    return parseFloat(speed.toFixed(1))
  }
  return 20.0
}

export function getVelocityBodyScale(radius: number): number {
  return radius <= 1.0 ? Math.max(0.12, radius) : Math.min(2.8, Math.pow(radius, 0.65))
}

export interface VelocityVectorRig {
  group: THREE.Group
  arrowMesh: THREE.Mesh
  pulseChevron: THREE.Mesh
  labelSprite: THREE.Sprite
}

export function createVelocityVectorRig(
  data: CelestialBodyData | MoonData,
  isMoon: boolean,
  visible: boolean,
): VelocityVectorRig | null {
  if (data.distance === 0 || data.name === 'Sun') {
    return null
  }
  // Include all major planets, dwarf planets, and major moons (Moon, etc.)
  if (isMoon && data.name !== 'Moon') {
    return null
  }

  const group = new THREE.Group()
  const bodyScale = getVelocityBodyScale(data.radius)

  if (!sharedVelHeadMat) {
    sharedVelHeadMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.9,
    })
    sharedVelHeadMat.userData.shared = true
  }

  // Combined direction shaft + arrow head in a single shared BufferGeometry (1 draw call instead of 2)
  const shaftLength = 1.1 * bodyScale
  const arrowMesh = new THREE.Mesh(getSharedVelArrowGeo(), sharedVelHeadMat)
  arrowMesh.scale.setScalar(bodyScale)
  group.add(arrowMesh)

  // Forward-pulsing chevron: one material shared by every body (driven by a common clock)
  if (!sharedVelPulseMat) {
    sharedVelPulseMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.85,
    })
    sharedVelPulseMat.userData.shared = true
  }
  const pulseChevron = new THREE.Mesh(getSharedVelPulseGeo(), sharedVelPulseMat)
  pulseChevron.scale.setScalar(bodyScale)
  pulseChevron.position.z = shaftLength * 0.5
  group.add(pulseChevron)

  // Telemetry readout sprite (canvas texture rendered lazily when camera approaches within LOD range)
  const spriteMat = new THREE.SpriteMaterial({
    map: getSharedPlaceholderSpriteTex(),
    transparent: true,
    depthTest: true,
    sizeAttenuation: true,
  })
  const labelSprite = new THREE.Sprite(spriteMat)
  labelSprite.scale.set(1.4 * bodyScale, 0.35 * bodyScale, 1)
  labelSprite.position.set(0, 0.38 * bodyScale, 0.65 * bodyScale)
  group.add(labelSprite)

  group.visible = visible
  return { group, arrowMesh, pulseChevron, labelSprite }
}

export function renderVelocityLabelTexture(sprite: THREE.Sprite, speed: number): void {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 64
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)'
    ctx.fillRect(0, 0, 256, 64)
    ctx.strokeStyle = '#38bdf8'
    ctx.lineWidth = 2
    if (typeof ctx.strokeRect === 'function') {
      ctx.strokeRect(2, 2, 252, 60)
    }

    ctx.fillStyle = '#38bdf8'
    ctx.font = 'bold 22px monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(`➜ ${speed} km/s`, 128, 32)
  }

  replaceSpriteTexture(sprite, new THREE.CanvasTexture(canvas))
}

export function updateVelocityVectorRig(
  group: THREE.Group,
  pulseChevron: THREE.Mesh | null,
  data: CelestialBodyData | MoonData,
  keplerState: KeplerianState,
  visualScale: number,
  needsTransformUpdate: boolean,
): void {
  const bodyScale = getVelocityBodyScale(data.radius)

  if (needsTransformUpdate) {
    tempTangent.set(keplerState.tx, keplerState.ty, keplerState.tz)
    if (tempTangent.lengthSq() > 1e-10) {
      tempTangent.normalize()
    } else {
      tempTangent.copy(unitZ)
    }
    const r = data.radius
    const clearanceR = data.name === 'Haumea' ? r * 1.45 : r
    const offsetDist = (clearanceR * 1.35 + bodyScale * 0.4) * visualScale
    group.position.copy(tempTangent).multiplyScalar(offsetDist)
    group.quaternion.setFromUnitVectors(unitZ, tempTangent)
  }

  if (pulseChevron && pulseChevron.visible) {
    pulseChevron.position.z = (0.2 + velocityPulseCycle * 0.9) * bodyScale
  }
}

export function renderLabelCanvas(
  canvas: HTMLCanvasElement,
  data: CelestialBodyData | MoonData,
): void {
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    return
  }

  const localizedName = i18n.getBodyName(data.name) || data.name
  const font = 'bold 34px "Exo 2", "Space Grotesk", "Outfit", Arial, sans-serif'
  ctx.font = font
  const measuredWidth =
    typeof ctx.measureText === 'function'
      ? ctx.measureText(localizedName).width
      : localizedName.length * 20
  const pillWidth = Math.max(224, Math.ceil(measuredWidth + 56))
  const canvasWidth = Math.max(256, pillWidth + 32)

  if (canvas.width !== canvasWidth) {
    canvas.width = canvasWidth
  }
  canvas.height = 256

  ctx.clearRect(0, 0, canvas.width, canvas.height)
  const cx = canvas.width / 2
  const pillX = cx - pillWidth / 2
  const accentHex = '#' + (data.color || 0x38bdf8).toString(16).padStart(6, '0')

  // Subtle dark glass pill behind text
  ctx.fillStyle = 'rgba(8, 14, 30, 0.82)'
  ctx.fillRect(pillX, 26, pillWidth, 54)
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)'
  ctx.lineWidth = 2
  if (typeof ctx.strokeRect === 'function') {
    ctx.strokeRect(pillX, 26, pillWidth, 54)
  }

  ctx.font = font
  ctx.fillStyle = '#f8fafc'
  ctx.textAlign = 'center'
  ctx.fillText(localizedName, cx, 64)

  // Observatory target reticle & pointer
  ctx.fillStyle = accentHex
  ctx.beginPath()
  ctx.arc(cx, 132, 26, 0, Math.PI * 2)
  ctx.fill()

  ctx.beginPath()
  ctx.moveTo(cx - 24, 138)
  ctx.lineTo(cx, 190)
  ctx.lineTo(cx + 24, 138)
  ctx.fill()

  ctx.fillStyle = '#040917'
  ctx.beginPath()
  ctx.arc(cx, 132, 12, 0, Math.PI * 2)
  ctx.fill()
}

export function createLabelSprite(radius: number, visible: boolean): THREE.Sprite {
  const material = new THREE.SpriteMaterial({
    map: getSharedPlaceholderSpriteTex(),
    transparent: true,
    depthTest: true,
    depthWrite: false,
    sizeAttenuation: false,
  })
  const sprite = new THREE.Sprite(material)
  sprite.scale.set(0.05, 0.05, 1)
  sprite.position.set(0, radius * 1.35, 0)
  sprite.visible = visible
  sprite.matrixAutoUpdate = false
  sprite.updateMatrix?.()
  return sprite
}

export function renderBodyLabelTexture(
  sprite: THREE.Sprite,
  data: CelestialBodyData | MoonData,
): void {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  renderLabelCanvas(canvas, data)
  replaceSpriteTexture(sprite, new THREE.CanvasTexture(canvas))
  const aspect = canvas.width / canvas.height
  sprite.scale.set(0.05 * aspect, 0.05, 1)
  sprite.updateMatrix?.()
}

export function refreshBodyLabelTexture(
  sprite: THREE.Sprite,
  data: CelestialBodyData | MoonData,
): void {
  if (!sprite.material?.map) {
    return
  }
  const canvas = sprite.material.map.image as HTMLCanvasElement | undefined
  if (canvas && typeof canvas.getContext === 'function') {
    renderLabelCanvas(canvas, data)
    sprite.material.map.needsUpdate = true
    const aspect = canvas.width / canvas.height
    sprite.scale.set(0.05 * aspect, 0.05, 1)
    sprite.updateMatrix?.()
  }
}

export function createAxesHelper(
  data: CelestialBodyData | MoonData,
  visible: boolean,
): THREE.AxesHelper | null {
  if (data.name === 'Sun') {
    return null
  }
  const axesHelper = new THREE.AxesHelper(data.radius * 2.5)
  axesHelper.visible = visible
  return axesHelper
}
