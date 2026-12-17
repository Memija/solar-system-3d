import * as THREE from 'three'

import {
  disposeLineObject,
  disposeMeshHierarchy,
  disposeSpacecraftMarkerSprite,
  getSharedMarkerTexture,
  syncSpacecraftMaterialColors,
} from './SpacecraftMaterials'
import { SPACECRAFT_LINE_OPACITY } from './trajectory/SpacecraftOrbit'

export interface SpacecraftVisualHost {
  mesh: THREE.Group
  orbitGroup: THREE.Group
  baseGroup: THREE.Group
  markerSprite: THREE.Sprite | null
  orbitLine: THREE.LineLoop | null
  escapeLine: THREE.Line | null
  transitLine: THREE.Line | null
  beaconMesh: THREE.Mesh | null
  subMeshes: THREE.Mesh[]
  materials: THREE.Material[]
  isActive: boolean
  spacecraftEnabled: boolean
  isOutsideMissionWindow: boolean
  isInTransit: boolean
  isReturning: boolean
  transitProgress: number
}

const _tempWorldPos = new THREE.Vector3()

export function canShowSpacecraftOrbitLine(
  host: SpacecraftVisualHost,
  baseVisible: boolean,
): boolean {
  return (
    baseVisible &&
    !host.isOutsideMissionWindow &&
    (!host.isInTransit || (!host.isReturning && host.transitProgress > 0.88))
  )
}

export function hideSpacecraftVisuals(host: SpacecraftVisualHost): void {
  host.mesh.visible = false
  if (host.markerSprite) {
    host.markerSprite.visible = false
  }
  if (host.beaconMesh) {
    host.beaconMesh.visible = false
  }
  if (host.orbitLine) {
    host.orbitLine.visible = false
  }
  if (host.escapeLine) {
    host.escapeLine.visible = false
  }
  if (host.transitLine) {
    host.transitLine.visible = false
  }
}

export function syncSpacecraftTrajectoryVisibility(
  host: SpacecraftVisualHost,
  baseVisible: boolean,
): void {
  if (host.orbitLine) {
    host.orbitLine.visible = canShowSpacecraftOrbitLine(host, baseVisible)
  }
  if (host.escapeLine) {
    host.escapeLine.visible = baseVisible && !host.isOutsideMissionWindow
  }
  if (host.transitLine) {
    host.transitLine.visible = baseVisible && !host.isOutsideMissionWindow && host.isInTransit
  }
}

export function applySpacecraftJourneyHighlight(host: SpacecraftVisualHost, active: boolean): void {
  if (host.orbitLine) {
    ;(host.orbitLine.material as THREE.LineBasicMaterial).opacity = active
      ? SPACECRAFT_LINE_OPACITY.orbitHighlight
      : SPACECRAFT_LINE_OPACITY.orbit
  }
  if (host.escapeLine) {
    ;(host.escapeLine.material as THREE.LineBasicMaterial).opacity = active
      ? SPACECRAFT_LINE_OPACITY.escapeHighlight
      : SPACECRAFT_LINE_OPACITY.escape
  }
  if (host.transitLine) {
    ;(host.transitLine.material as THREE.LineBasicMaterial).opacity = active
      ? SPACECRAFT_LINE_OPACITY.transitHighlight
      : SPACECRAFT_LINE_OPACITY.transit
  }
}

export function syncSpacecraftActiveAppearance(host: SpacecraftVisualHost): void {
  syncSpacecraftMaterialColors(host.materials, host.isActive)
  if (host.markerSprite) {
    const nextTex = getSharedMarkerTexture(host.isActive)
    if (host.markerSprite.material.map !== nextTex) {
      host.markerSprite.material.map = nextTex
      host.markerSprite.material.needsUpdate = true
    }
  }
}

export function applySpacecraftShadowCasting(host: SpacecraftVisualHost, enabled: boolean): void {
  for (let i = 0; i < host.subMeshes.length; i++) {
    const m = host.subMeshes[i]
    if (m !== host.beaconMesh) {
      m.castShadow = enabled
      m.receiveShadow = enabled
    }
  }
}

export function updateSpacecraftLodState(
  host: SpacecraftVisualHost,
  cameraWorldPos: THREE.Vector3,
  isFocused: boolean,
  orbitEnabled: boolean,
  visualRadius: number,
  ensureBuilt: () => void,
): boolean {
  if (!host.spacecraftEnabled || !host.baseGroup.visible) {
    hideSpacecraftVisuals(host)
    return false
  }
  host.orbitGroup.getWorldPosition(_tempWorldPos)
  const distSq = cameraWorldPos.distanceToSquared(_tempWorldPos)
  const showMesh = isFocused || distSq <= 650 * 650
  if (showMesh) {
    ensureBuilt()
  }
  host.mesh.visible = showMesh
  syncSpacecraftTrajectoryVisibility(host, orbitEnabled)
  const closeFadeDist = visualRadius * 12
  if (host.markerSprite) {
    host.markerSprite.visible = distSq > closeFadeDist * closeFadeDist
  }
  const beaconInLodRange = showMesh && (isFocused || distSq <= 160 * 160)
  if (host.beaconMesh) {
    host.beaconMesh.visible = beaconInLodRange
  }
  return beaconInLodRange
}

export function disposeSpacecraftVisuals(host: SpacecraftVisualHost): void {
  disposeMeshHierarchy(host.mesh)
  host.mesh.clear()
  disposeSpacecraftMarkerSprite(host.markerSprite)
  host.markerSprite = null

  disposeLineObject(host.orbitLine)
  host.orbitLine = null
  disposeLineObject(host.escapeLine)
  host.escapeLine = null
  disposeLineObject(host.transitLine)
  host.transitLine = null

  host.materials.forEach((m) => m.dispose())
  host.materials.length = 0
  host.beaconMesh = null
  host.subMeshes.length = 0

  host.orbitGroup.parent?.remove(host.orbitGroup)
  host.baseGroup.parent?.remove(host.baseGroup)
}
