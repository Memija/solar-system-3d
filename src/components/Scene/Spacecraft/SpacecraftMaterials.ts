import * as THREE from 'three'

export type PbrBucket = 'chrome' | 'metal' | 'foil' | 'matte' | 'dark'

export interface SpacecraftModelContext {
  mesh: THREE.Group
  materials: THREE.Material[]
}

export interface CrinkledFoilOptions {
  topR: number
  bottomR: number
  height: number
  radialSegs: number
  heightSegs: number
  paletteHex: number[]
  crinkleAmp?: number
  minRadius?: number
  freqX?: number
  freqY?: number
  freqZ?: number
  jitterBase?: number
  jitterRange?: number
}

const BUCKET_ENV_INTENSITY: Record<PbrBucket, number> = {
  chrome: 1.05,
  metal: 0.65,
  foil: 0.54,
  dark: 0.3,
  matte: 0.24,
}

let sharedBeaconGeo: THREE.SphereGeometry | null = null
let sharedActiveMarkerTex: THREE.Texture | null = null
let sharedInactiveMarkerTex: THREE.Texture | null = null

export function getDefaultModelScale(name: string): number {
  if (name.includes('ISS') || name.includes('Hubble')) {
    return 0.5
  }
  if (name.includes('Voyager')) {
    return 2.0
  }
  if (
    name.includes('James Webb') ||
    name.includes('Cassini') ||
    name.includes('Sputnik') ||
    name.includes('Apollo')
  ) {
    return 1.5
  }
  return 1.0
}

export function getRawModelRadius(name: string): number {
  if (name.includes('ISS')) {
    return 0.4
  }
  if (name.includes('Hubble')) {
    return 0.3
  }
  if (name.includes('Sputnik')) {
    return 0.34
  }
  if (name.includes('Apollo')) {
    return 0.42
  }
  if (name.includes('James Webb')) {
    return 0.46
  }
  if (name.includes('Cassini')) {
    return 0.46
  }
  if (name.includes('Voyager')) {
    return 0.54
  }
  return 0.24
}

export function isMeshStandardMaterial(mat: THREE.Material): mat is THREE.MeshStandardMaterial {
  return (
    mat instanceof THREE.MeshStandardMaterial ||
    Boolean((mat as Partial<THREE.MeshStandardMaterial>).isMeshStandardMaterial)
  )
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

export function disposeLineObject(line: THREE.Line | THREE.LineLoop | null): void {
  if (!line) {
    return
  }
  line.geometry?.dispose()
  disposeMaterial(line.material)
}

export function disposeMeshHierarchy(root: THREE.Object3D): void {
  root.traverse((child) => {
    if ((child as Partial<THREE.Mesh>).isMesh) {
      const mesh = child as THREE.Mesh
      if (mesh.geometry && !mesh.geometry.userData?.shared) {
        mesh.geometry.dispose()
      }
      disposeMaterial(mesh.material)
    }
  })
}

export function createSpacecraftMaterial(
  ctx: SpacecraftModelContext,
  hex: number,
  bucket: PbrBucket,
  roughness = 0.34,
  metalness = 0.55,
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color: hex, roughness, metalness })
  mat.userData.pbrBucket = bucket
  ctx.materials.push(mat)
  return mat
}

export function addSpacecraftStrut(
  target: THREE.Object3D,
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  radius: number,
  mat: THREE.Material,
  radialSegs = 6,
): void {
  const dir = new THREE.Vector3().subVectors(p2, p1)
  const len = dir.length()
  if (len < 1e-5) {
    return
  }
  const geo = new THREE.CylinderGeometry(radius, radius, len, radialSegs)
  const strut = new THREE.Mesh(geo, mat)
  strut.position.copy(p1).addScaledVector(dir, 0.5)
  strut.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize())
  target.add(strut)
}

export function createCrinkledFoilCylinder(options: CrinkledFoilOptions): THREE.BufferGeometry {
  const {
    topR,
    bottomR,
    height,
    radialSegs,
    heightSegs,
    paletteHex,
    crinkleAmp = 0.022,
    minRadius = Math.min(topR, bottomR) * 0.5,
    freqX = 78,
    freqY = 92,
    freqZ = 68,
    jitterBase = 0.95,
    jitterRange = 0.1,
  } = options

  const geo = new THREE.CylinderGeometry(
    topR,
    bottomR,
    height,
    radialSegs,
    heightSegs,
  ).toNonIndexed()
  const pos = geo.getAttribute('position') as THREE.BufferAttribute
  const cols = new Float32Array(pos.count * 3)
  const palette = paletteHex.map((h) => new THREE.Color(h))

  for (let t = 0; t < pos.count; t += 3) {
    const hash = Math.abs(Math.sin(t * 12.9898 + 4.1414) * 43758.5453)
    const c = palette[Math.floor(hash * palette.length) % palette.length]
    const jitter = jitterBase + (hash - Math.floor(hash)) * jitterRange
    for (let k = 0; k < 3; k++) {
      const idx = t + k
      const vx = pos.getX(idx)
      const vy = pos.getY(idx)
      const vz = pos.getZ(idx)
      if (Math.hypot(vx, vz) > minRadius) {
        const crinkle = 1.0 + Math.sin(vx * freqX + vy * freqY + vz * freqZ) * crinkleAmp
        pos.setXYZ(idx, vx * crinkle, vy, vz * crinkle)
      }
      cols[idx * 3] = Math.min(1, c.r * jitter)
      cols[idx * 3 + 1] = Math.min(1, c.g * jitter)
      cols[idx * 3 + 2] = Math.min(1, c.b * jitter)
    }
  }

  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3))
  geo.computeVertexNormals()
  return geo
}

export function getSharedBeaconGeometry(): THREE.SphereGeometry {
  if (!sharedBeaconGeo) {
    sharedBeaconGeo = new THREE.SphereGeometry(0.04, 8, 8)
    sharedBeaconGeo.userData.shared = true
  }
  return sharedBeaconGeo
}

function createCanvasMarkerTexture(active: boolean): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') {
    return null
  }
  const size = 64
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx || typeof ctx.beginPath !== 'function') {
    return null
  }

  ctx.clearRect(0, 0, size, size)
  const c = size / 2
  const strokeColor = active ? '#38bdf8' : '#f59e0b'
  const glowColor = active ? 'rgba(56, 189, 248, 0.32)' : 'rgba(245, 158, 11, 0.32)'

  // Soft outer telemetry halo
  ctx.fillStyle = glowColor
  ctx.beginPath()
  ctx.arc(c, c, 20, 0, Math.PI * 2)
  ctx.fill()

  // Dark observatory contrast backing inside diamond
  ctx.fillStyle = 'rgba(4, 10, 24, 0.78)'
  ctx.beginPath()
  ctx.moveTo(c, c - 13)
  ctx.lineTo(c + 13, c)
  ctx.lineTo(c, c + 13)
  ctx.lineTo(c - 13, c)
  ctx.closePath()
  ctx.fill()

  // Crisp diamond reticle border
  ctx.strokeStyle = strokeColor
  ctx.lineWidth = 2.6
  ctx.stroke()

  // Bright central spacecraft telemetry core
  ctx.fillStyle = '#f8fafc'
  ctx.beginPath()
  ctx.arc(c, c, 4.2, 0, Math.PI * 2)
  ctx.fill()

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function createFallbackMarkerTexture(active: boolean): THREE.DataTexture {
  const fbSize = 16
  const data = new Uint8Array(fbSize * fbSize * 4)
  const cr = active ? 56 : 245
  const cg = active ? 189 : 158
  const cb = active ? 248 : 11
  const mid = (fbSize - 1) * 0.5

  for (let y = 0; y < fbSize; y++) {
    for (let x = 0; x < fbSize; x++) {
      const manhattan = Math.abs(x - mid) + Math.abs(y - mid)
      const idx = (y * fbSize + x) * 4
      if (manhattan <= 2.2) {
        data[idx] = 248
        data[idx + 1] = 250
        data[idx + 2] = 252
        data[idx + 3] = 255
      } else if (manhattan >= 4.2 && manhattan <= 6.2) {
        data[idx] = cr
        data[idx + 1] = cg
        data[idx + 2] = cb
        data[idx + 3] = 235
      }
    }
  }

  const tex = new THREE.DataTexture(data, fbSize, fbSize, THREE.RGBAFormat)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

export function getSharedMarkerTexture(active: boolean): THREE.Texture {
  const cached = active ? sharedActiveMarkerTex : sharedInactiveMarkerTex
  if (cached) {
    return cached
  }

  const tex: THREE.Texture =
    createCanvasMarkerTexture(active) ?? createFallbackMarkerTexture(active)
  tex.userData.shared = true
  if (active) {
    sharedActiveMarkerTex = tex
  } else {
    sharedInactiveMarkerTex = tex
  }
  return tex
}

export function createSpacecraftMarkerSprite(isActive: boolean, visible: boolean): THREE.Sprite {
  const spriteMat = new THREE.SpriteMaterial({
    map: getSharedMarkerTexture(isActive),
    transparent: true,
    depthTest: true,
    depthWrite: false,
    sizeAttenuation: false,
  })
  const markerSprite = new THREE.Sprite(spriteMat)
  markerSprite.scale.set(0.024, 0.024, 1)
  markerSprite.renderOrder = 12
  markerSprite.visible = visible
  return markerSprite
}

export function disposeSpacecraftMarkerSprite(markerSprite: THREE.Sprite | null): void {
  if (!markerSprite) {
    return
  }
  if (markerSprite.material?.map && !markerSprite.material.map.userData?.shared) {
    markerSprite.material.map.dispose()
  }
  markerSprite.material?.dispose()
  markerSprite.parent?.remove(markerSprite)
}

export function applyEnvironmentMapToMaterials(
  materials: THREE.Material[],
  envMap: THREE.Texture | null,
): void {
  if (!envMap) {
    return
  }
  for (const mat of materials) {
    if (isMeshStandardMaterial(mat)) {
      const bucket = mat.userData?.pbrBucket as PbrBucket | undefined
      mat.envMap = envMap
      mat.envMapIntensity = bucket ? BUCKET_ENV_INTENSITY[bucket] : 0.65
      mat.needsUpdate = true
    }
  }
}

export function syncSpacecraftMaterialColors(materials: THREE.Material[], isActive: boolean): void {
  for (let i = 0; i < materials.length; i++) {
    const mat = materials[i]
    if (mat instanceof THREE.MeshStandardMaterial) {
      if (mat.userData.originalColor === undefined) {
        mat.userData.originalColor = mat.color.getHex()
      }
      const isDarkBucket = mat.userData.pbrBucket === 'dark'
      if (!isActive) {
        // Subtle archival warm tint that preserves authentic foil/hull/window contrast
        // (avoid washing historical spacecraft like Apollo 11 into an orange glowing silhouette)
        mat.color.setHex(isDarkBucket ? 0xffffff : 0xf4ede2)
        mat.emissive.setHex(isDarkBucket ? 0x0b0d12 : 0x1e1b16)
      } else {
        mat.color.setHex(mat.userData.originalColor as number)
        mat.emissive.setHex(isDarkBucket ? 0x0b0f18 : 0x1e2a3d)
      }
    } else if (mat instanceof THREE.MeshBasicMaterial) {
      if (mat.userData.originalColor === undefined) {
        mat.userData.originalColor = mat.color.getHex()
      }
      mat.color.setHex(!isActive ? 0xf59e0b : 0x38bdf8)
    }
  }
}

export function stepSpacecraftBeacon(options: {
  beaconMesh: THREE.Mesh | null
  beaconMaterial: THREE.MeshBasicMaterial | null
  visible: boolean
  isActive: boolean
  beaconTimer: number
  step: number
}): number {
  const { beaconMesh, beaconMaterial, visible, isActive, step } = options
  let timer = options.beaconTimer
  if (!beaconMesh || !beaconMaterial) {
    return timer
  }
  if (!visible) {
    beaconMesh.visible = false
    return timer
  }
  if (isActive) {
    if (step > 0) {
      timer += step * 4
      beaconMaterial.opacity = Math.sin(timer) > 0.3 ? 0.95 : 0.35
    } else {
      beaconMaterial.opacity = 0.85
    }
  } else {
    beaconMaterial.opacity = 0.68
  }
  beaconMesh.visible = true
  return timer
}
