import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import {
  applySpacecraftJourneyHighlight,
  applySpacecraftShadowCasting,
  canShowSpacecraftOrbitLine,
  disposeSpacecraftVisuals,
  hideSpacecraftVisuals,
  type SpacecraftVisualHost,
  syncSpacecraftActiveAppearance,
  syncSpacecraftTrajectoryVisibility,
  updateSpacecraftLodState,
} from './SpacecraftVisuals'
import { SPACECRAFT_LINE_OPACITY } from './trajectory/SpacecraftOrbit'

function createVisualHost(): SpacecraftVisualHost {
  const parent = new THREE.Group()
  const baseGroup = new THREE.Group()
  const orbitGroup = new THREE.Group()
  const mesh = new THREE.Group()
  parent.add(baseGroup)
  baseGroup.add(orbitGroup)
  orbitGroup.add(mesh)

  const bodyMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.1, 0.1),
    new THREE.MeshStandardMaterial({ color: 0xcccccc }),
  )
  const beaconMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.04, 4, 4),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
  )
  mesh.add(bodyMesh, beaconMesh)

  const orbitLine = new THREE.LineLoop(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({ transparent: true, opacity: SPACECRAFT_LINE_OPACITY.orbit }),
  )
  const escapeLine = new THREE.Line(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({ transparent: true, opacity: SPACECRAFT_LINE_OPACITY.escape }),
  )
  const transitLine = new THREE.Line(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({ transparent: true, opacity: SPACECRAFT_LINE_OPACITY.transit }),
  )
  const markerSprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true }))
  orbitGroup.add(markerSprite)

  return {
    mesh,
    orbitGroup,
    baseGroup,
    markerSprite,
    orbitLine,
    escapeLine,
    transitLine,
    beaconMesh,
    subMeshes: [bodyMesh, beaconMesh],
    materials: [bodyMesh.material, beaconMesh.material],
    isActive: true,
    spacecraftEnabled: true,
    isOutsideMissionWindow: false,
    isInTransit: false,
    isReturning: false,
    transitProgress: 1,
  }
}

describe('SpacecraftVisuals', () => {
  it('manages trajectory visibility, journey highlights, shadow casting, active colors, and disposal', () => {
    const host = createVisualHost()

    // Orbit line visibility obeys transit and return rules
    expect(canShowSpacecraftOrbitLine(host, true)).toBe(true)
    host.isInTransit = true
    host.transitProgress = 0.5
    expect(canShowSpacecraftOrbitLine(host, true)).toBe(false)
    host.transitProgress = 0.92
    expect(canShowSpacecraftOrbitLine(host, true)).toBe(true)
    host.isReturning = true
    expect(canShowSpacecraftOrbitLine(host, true)).toBe(false)

    syncSpacecraftTrajectoryVisibility(host, true)
    expect(host.orbitLine?.visible).toBe(false)
    expect(host.escapeLine?.visible).toBe(true)
    expect(host.transitLine?.visible).toBe(true)

    // Journey highlight toggles all 3 trajectory line opacities consistently
    applySpacecraftJourneyHighlight(host, true)
    expect((host.orbitLine?.material as THREE.LineBasicMaterial).opacity).toBe(
      SPACECRAFT_LINE_OPACITY.orbitHighlight,
    )
    expect((host.escapeLine?.material as THREE.LineBasicMaterial).opacity).toBe(
      SPACECRAFT_LINE_OPACITY.escapeHighlight,
    )
    expect((host.transitLine?.material as THREE.LineBasicMaterial).opacity).toBe(
      SPACECRAFT_LINE_OPACITY.transitHighlight,
    )
    applySpacecraftJourneyHighlight(host, false)
    expect((host.orbitLine?.material as THREE.LineBasicMaterial).opacity).toBe(
      SPACECRAFT_LINE_OPACITY.orbit,
    )
    expect((host.transitLine?.material as THREE.LineBasicMaterial).opacity).toBe(
      SPACECRAFT_LINE_OPACITY.transit,
    )

    // Shadow casting applies to structural meshes only, never the beacon
    applySpacecraftShadowCasting(host, true)
    expect(host.subMeshes[0].castShadow).toBe(true)
    expect(host.subMeshes[0].receiveShadow).toBe(true)
    expect(host.beaconMesh?.castShadow).toBe(false)

    // Active appearance swaps marker texture and material tint
    host.isActive = false
    syncSpacecraftActiveAppearance(host)
    expect(host.markerSprite?.material.map).toBeTruthy()

    // hideSpacecraftVisuals hides all visual parts
    hideSpacecraftVisuals(host)
    expect(host.mesh.visible).toBe(false)
    expect(host.markerSprite?.visible).toBe(false)
    expect(host.beaconMesh?.visible).toBe(false)
    expect(host.orbitLine?.visible).toBe(false)
    expect(host.escapeLine?.visible).toBe(false)
    expect(host.transitLine?.visible).toBe(false)

    // Disposal clears all resources, nulls handles, and detaches groups cleanly
    disposeSpacecraftVisuals(host)
    expect(host.orbitLine).toBeNull()
    expect(host.escapeLine).toBeNull()
    expect(host.transitLine).toBeNull()
    expect(host.markerSprite).toBeNull()
    expect(host.beaconMesh).toBeNull()
    expect(host.materials).toHaveLength(0)
    expect(host.subMeshes).toHaveLength(0)
    expect(host.baseGroup.parent).toBeNull()
  })

  it('computes LOD mesh, marker sprite, and beacon ranges cleanly', () => {
    const host = createVisualHost()
    const ensureBuilt = vi.fn()

    // Disabled spacecraft hides everything and returns false
    host.spacecraftEnabled = false
    expect(
      updateSpacecraftLodState(host, new THREE.Vector3(0, 0, 50), false, true, 0.5, ensureBuilt),
    ).toBe(false)
    expect(ensureBuilt).not.toHaveBeenCalled()

    // Far (> 650) hides mesh & beacon, shows marker sprite
    host.spacecraftEnabled = true
    expect(
      updateSpacecraftLodState(host, new THREE.Vector3(0, 0, 900), false, true, 0.5, ensureBuilt),
    ).toBe(false)
    expect(host.mesh.visible).toBe(false)
    expect(host.markerSprite?.visible).toBe(true)
    expect(host.beaconMesh?.visible).toBe(false)

    // Mid distance (250) builds/shows mesh & marker sprite, hides beacon (> 160)
    expect(
      updateSpacecraftLodState(host, new THREE.Vector3(0, 0, 250), false, true, 0.5, ensureBuilt),
    ).toBe(false)
    expect(ensureBuilt).toHaveBeenCalledTimes(1)
    expect(host.mesh.visible).toBe(true)
    expect(host.markerSprite?.visible).toBe(true)
    expect(host.beaconMesh?.visible).toBe(false)

    // Very close (2 < 0.5 * 12) hides marker sprite and shows mesh + beacon
    expect(
      updateSpacecraftLodState(host, new THREE.Vector3(0, 0, 2), false, true, 0.5, ensureBuilt),
    ).toBe(true)
    expect(host.mesh.visible).toBe(true)
    expect(host.markerSprite?.visible).toBe(false)
    expect(host.beaconMesh?.visible).toBe(true)

    // Focused overrides far distance to show both mesh and beacon
    expect(
      updateSpacecraftLodState(host, new THREE.Vector3(0, 0, 2000), true, true, 0.5, ensureBuilt),
    ).toBe(true)
    expect(host.mesh.visible).toBe(true)
    expect(host.beaconMesh?.visible).toBe(true)

    disposeSpacecraftVisuals(host)
  })
})
