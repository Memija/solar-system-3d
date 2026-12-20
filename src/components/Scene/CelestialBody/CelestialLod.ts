import * as THREE from 'three'

import type { CelestialBodyData, MoonData } from '../../../types'
import { TextureGenerator } from '../../../utils/textures/texture-generator'
import { getSharedAtmoHighGeo, getSharedAtmoLowGeo } from './geometry/CelestialGeometry'

export interface CelestialLodTarget {
  readonly data: CelestialBodyData | MoonData
  readonly isMoon: boolean
  readonly orbitGroup: THREE.Group
  readonly tiltGroup: THREE.Group
  readonly mesh: THREE.Mesh | null
  readonly cloudMesh?: THREE.Mesh
  readonly atmosphereMesh?: THREE.Mesh
  readonly auroraMeshNorth: THREE.Mesh | null
  readonly auroraMeshSouth: THREE.Mesh | null
  readonly ringMeshes: THREE.Mesh[]
  readonly labelSprite: THREE.Sprite | null
  readonly velocityArrowMesh: THREE.Mesh | null
  readonly velocityPulseChevron: THREE.Mesh | null
  readonly velocityLabelSprite: THREE.Sprite | null
  readonly orbitLine: THREE.LineLoop | null
  readonly trailLine: THREE.Line | null
  readonly meteorParticles: THREE.LineSegments | null
  readonly hasAttachedChildren: boolean
  readonly hasShadowCastingChild: boolean
  isCulled: boolean
  readonly moons: CelestialLodTarget[]
  applyGeometryLOD(useHighGeom: boolean): void
  ensureLabelRendered(): void
  ensureVelocityLabelRendered(): void
  isOrbitEnabledForLod(): boolean
  isMoonsEnabledForLod(): boolean
  resyncAfterUncull(): void
}

interface MoonLodContext {
  distSq: number
  scale: number
  isFocused: boolean
  useHighGeom: boolean
  enableMoonShadows: boolean
  showVelDetail: boolean
  loadDetailTextures: boolean
  parentMoonsEnabled: boolean
}

const tempWorldPos = new THREE.Vector3()
const sharedMoonCtx: MoonLodContext = {
  distSq: 0,
  scale: 1,
  isFocused: false,
  useHighGeom: false,
  enableMoonShadows: false,
  showVelDetail: false,
  loadDetailTextures: false,
  parentMoonsEnabled: true,
}

function updateMoonLOD(moon: CelestialLodTarget, ctx: MoonLodContext): void {
  const moonRadius = Math.max(0.02, moon.data.radius * ctx.scale)
  const moonVisMaxDist = Math.max(150, moonRadius * 350)
  const showMoonMesh = ctx.isFocused || ctx.distSq <= moonVisMaxDist * moonVisMaxDist

  if (moon.mesh) {
    moon.mesh.visible = showMoonMesh
    moon.mesh.castShadow = showMoonMesh && ctx.enableMoonShadows
    moon.mesh.receiveShadow = showMoonMesh && ctx.enableMoonShadows
    if (showMoonMesh) {
      moon.applyGeometryLOD(ctx.useHighGeom)
    }
  }

  if (moon.orbitLine) {
    moon.orbitLine.visible = moon.isOrbitEnabledForLod() && ctx.parentMoonsEnabled && showMoonMesh
  }

  if (moon.atmosphereMesh) {
    const moonAtmoMaxDist = moonRadius * 180
    const showMoonAtmo =
      showMoonMesh && (ctx.isFocused || ctx.distSq <= moonAtmoMaxDist * moonAtmoMaxDist)
    moon.atmosphereMesh.visible = showMoonAtmo
    if (showMoonAtmo) {
      const targetAtmoGeo = ctx.useHighGeom ? getSharedAtmoHighGeo() : getSharedAtmoLowGeo()
      if (moon.atmosphereMesh.geometry !== targetAtmoGeo) {
        moon.atmosphereMesh.geometry = targetAtmoGeo
      }
    }
  }

  if (moon.labelSprite?.visible) {
    moon.ensureLabelRendered()
  }
  if (moon.velocityArrowMesh) {
    moon.velocityArrowMesh.visible = ctx.showVelDetail
  }
  if (moon.velocityPulseChevron) {
    moon.velocityPulseChevron.visible = ctx.showVelDetail
  }
  if (moon.velocityLabelSprite) {
    moon.velocityLabelSprite.visible = ctx.showVelDetail
    if (ctx.showVelDetail) {
      moon.ensureVelocityLabelRendered()
    }
  }

  const moonActive =
    showMoonMesh ||
    Boolean(moon.orbitLine?.visible) ||
    Boolean(moon.labelSprite?.visible) ||
    Boolean(moon.trailLine?.visible) ||
    Boolean(moon.meteorParticles?.visible) ||
    moon.hasAttachedChildren
  if (moon.isCulled === moonActive) {
    moon.isCulled = !moonActive
    moon.orbitGroup.matrixAutoUpdate = moonActive
    if (moon.mesh) {
      moon.mesh.matrixAutoUpdate = moonActive
    }
    if (moonActive) {
      moon.resyncAfterUncull()
    }
  }
  if (ctx.loadDetailTextures || (showMoonMesh && moon.data.name === 'Moon')) {
    TextureGenerator.ensureDeferredLoaded?.(moon.data.name)
  }
}

export function updateCelestialBodyLOD(
  body: CelestialLodTarget,
  cameraWorldPos: THREE.Vector3,
  isFocused: boolean = false,
): void {
  body.orbitGroup.getWorldPosition(tempWorldPos)
  const distSq = cameraWorldPos.distanceToSquared(tempWorldPos)
  const scale = body.tiltGroup ? body.tiltGroup.scale.x : 1.0
  const effectiveRadius = Math.max(0.05, body.data.radius * scale)

  const geomLodMaxDist =
    body.data.name === 'Sun' ? effectiveRadius * 12 : Math.max(140, effectiveRadius * 42)
  const useHighGeom = isFocused || distSq <= geomLodMaxDist * geomLodMaxDist

  if (body.auroraMeshNorth && body.auroraMeshSouth) {
    const auroraMaxDist = effectiveRadius * 65
    const showAurora = isFocused || distSq <= auroraMaxDist * auroraMaxDist
    body.auroraMeshNorth.visible = showAurora
    body.auroraMeshSouth.visible = showAurora
  }

  const moonShadowMaxDist = Math.max(140, effectiveRadius * 22)
  const enableMoonShadows = isFocused || distSq <= moonShadowMaxDist * moonShadowMaxDist

  if (body.cloudMesh) {
    const cloudMaxDist = effectiveRadius * 95
    const showClouds = isFocused || distSq <= cloudMaxDist * cloudMaxDist
    body.cloudMesh.visible = showClouds
    body.cloudMesh.receiveShadow =
      showClouds && ((body.moons.length > 0 && enableMoonShadows) || body.hasShadowCastingChild)
    if (showClouds) {
      TextureGenerator.ensureDeferredLoaded?.('EarthClouds')
    }
  }

  if (body.atmosphereMesh) {
    const atmoMaxDist = effectiveRadius * 95
    const showAtmo = isFocused || distSq <= atmoMaxDist * atmoMaxDist
    body.atmosphereMesh.visible = showAtmo
    if (showAtmo) {
      const targetAtmoGeo = useHighGeom ? getSharedAtmoHighGeo() : getSharedAtmoLowGeo()
      if (body.atmosphereMesh.geometry !== targetAtmoGeo) {
        body.atmosphereMesh.geometry = targetAtmoGeo
      }
    }
  }

  const detailTexMaxDist = Math.max(60, effectiveRadius * 18)
  const loadDetailTextures = isFocused || distSq <= detailTexMaxDist * detailTexMaxDist
  if (loadDetailTextures) {
    TextureGenerator.ensureDeferredLoaded?.(body.data.name)
  }

  if (body.labelSprite?.visible) {
    body.ensureLabelRendered()
  }

  const velArrowMaxDist = Math.max(140, effectiveRadius * 50)
  const showVelArrow = isFocused || distSq <= velArrowMaxDist * velArrowMaxDist
  if (body.velocityArrowMesh) {
    body.velocityArrowMesh.visible = showVelArrow
  }

  const velDetailMaxDist = Math.max(95, effectiveRadius * 45)
  const showVelDetail = isFocused || distSq <= velDetailMaxDist * velDetailMaxDist
  if (body.velocityPulseChevron) {
    body.velocityPulseChevron.visible = showVelDetail
  }
  if (body.velocityLabelSprite) {
    body.velocityLabelSprite.visible = showVelDetail
    if (showVelDetail) {
      body.ensureVelocityLabelRendered()
    }
  }

  const isDwarf = 'isDwarfPlanet' in body.data && Boolean(body.data.isDwarfPlanet)
  const showBodyMesh =
    !isDwarf || isFocused || distSq <= Math.pow(Math.max(260, effectiveRadius * 900), 2)
  if (body.mesh && isDwarf) {
    body.mesh.visible = showBodyMesh
  }

  if (body.mesh && showBodyMesh) {
    body.applyGeometryLOD(useHighGeom)
  }

  if (body.mesh && !body.isMoon && body.data.name !== 'Sun') {
    const hasActiveMoonShadow = body.moons.length > 0 && enableMoonShadows
    body.mesh.castShadow = showBodyMesh && (body.ringMeshes.length > 0 || hasActiveMoonShadow)
    body.mesh.receiveShadow = showBodyMesh && (hasActiveMoonShadow || body.hasShadowCastingChild)
  }

  sharedMoonCtx.distSq = distSq
  sharedMoonCtx.scale = scale
  sharedMoonCtx.isFocused = isFocused
  sharedMoonCtx.useHighGeom = useHighGeom
  sharedMoonCtx.enableMoonShadows = enableMoonShadows
  sharedMoonCtx.showVelDetail = showVelDetail
  sharedMoonCtx.loadDetailTextures = loadDetailTextures
  sharedMoonCtx.parentMoonsEnabled = body.isMoonsEnabledForLod()

  for (let i = 0; i < body.moons.length; i++) {
    updateMoonLOD(body.moons[i], sharedMoonCtx)
  }
}
