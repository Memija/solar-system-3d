import * as THREE from 'three'

export type PbrBucket = 'chrome' | 'metal' | 'foil' | 'matte' | 'dark'

export interface SpacecraftModelContext {
  mesh: THREE.Group
  materials: THREE.Material[]
}

interface SpacecraftVisualSpec {
  readonly match: string
  readonly defaultScale: number
  readonly rawRadius: number
}

const SPACECRAFT_VISUAL_SPECS: readonly SpacecraftVisualSpec[] = [
  { match: 'ISS', defaultScale: 0.5, rawRadius: 0.4 },
  { match: 'Hubble', defaultScale: 0.5, rawRadius: 0.3 },
  { match: 'Sputnik', defaultScale: 1.5, rawRadius: 0.34 },
  { match: 'Apollo', defaultScale: 1.5, rawRadius: 0.42 },
  { match: 'James Webb', defaultScale: 1.5, rawRadius: 0.46 },
  { match: 'Cassini', defaultScale: 1.5, rawRadius: 0.46 },
  { match: 'Voyager', defaultScale: 2.0, rawRadius: 0.54 },
]

const BUCKET_ENV_INTENSITY: Record<PbrBucket, number> = {
  chrome: 1.05,
  metal: 0.65,
  foil: 0.54,
  dark: 0.3,
  matte: 0.24,
}

let sharedActiveMarkerTex: THREE.Texture | null = null
let sharedInactiveMarkerTex: THREE.Texture | null = null

function findVisualSpec(name: string): SpacecraftVisualSpec | undefined {
  for (let i = 0; i < SPACECRAFT_VISUAL_SPECS.length; i++) {
    if (name.includes(SPACECRAFT_VISUAL_SPECS[i].match)) {
      return SPACECRAFT_VISUAL_SPECS[i]
    }
  }
  return undefined
}

export function getDefaultModelScale(name: string): number {
  return findVisualSpec(name)?.defaultScale ?? 1.0
}

export function getRawModelRadius(name: string): number {
  return findVisualSpec(name)?.rawRadius ?? 0.24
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

export function resetSharedMarkerTexturesForTest(): void {
  sharedActiveMarkerTex?.dispose()
  sharedInactiveMarkerTex?.dispose()
  sharedActiveMarkerTex = null
  sharedInactiveMarkerTex = null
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

export function stepSpacecraftBeacon(
  beaconMesh: THREE.Mesh | null,
  beaconMaterial: THREE.MeshBasicMaterial | null,
  visible: boolean,
  isActive: boolean,
  beaconTimer: number,
  step: number,
): number {
  let timer = beaconTimer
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
