import * as THREE from 'three'

import type { SpacecraftData } from '../../../../types'
import { buildApolloModel } from './SpacecraftApolloModel'
import { buildCassiniModel } from './SpacecraftCassiniModel'
import { getSharedBeaconGeometry, type SpacecraftModelContext } from './SpacecraftGeometryHelpers'
import { buildHubbleModel } from './SpacecraftHubbleModel'
import { buildIssModel } from './SpacecraftIssModel'
import { buildJwstModel } from './SpacecraftJwstModel'
import { mergeStaticSubMeshes } from './SpacecraftMeshMerger'
import { buildSputnikModel } from './SpacecraftSputnikModel'
import { buildVoyagerModel } from './SpacecraftVoyagerModel'

export { mergeStaticSubMeshes }

interface BeaconTransformSpec {
  readonly match: string
  readonly position: readonly [number, number, number]
  readonly scale: number
}

export interface BuiltSpacecraftModel {
  beaconMesh: THREE.Mesh
  beaconMaterial: THREE.MeshBasicMaterial
  subMeshes: THREE.Mesh[]
}

const BEACON_TRANSFORMS: readonly BeaconTransformSpec[] = [
  { match: 'Apollo', position: [-0.08, 0.22, 0], scale: 0.55 },
  { match: 'Sputnik', position: [0.06, 0.17, 0], scale: 0.42 },
  { match: 'ISS', position: [0, 0.15, 0], scale: 0.45 },
  { match: 'Hubble', position: [0, 0.29, 0], scale: 0.42 },
  { match: 'James Webb', position: [0, 0.34, 0], scale: 0.45 },
  { match: 'Cassini', position: [0, 0.34, 0], scale: 0.45 },
  { match: 'Voyager', position: [0, 0.28, 0.06], scale: 0.4 },
]

function configureBeaconTransform(name: string, beaconMesh: THREE.Mesh): void {
  for (let i = 0; i < BEACON_TRANSFORMS.length; i++) {
    const spec = BEACON_TRANSFORMS[i]
    if (name.includes(spec.match)) {
      beaconMesh.position.set(spec.position[0], spec.position[1], spec.position[2])
      beaconMesh.scale.setScalar(spec.scale)
      return
    }
  }
  beaconMesh.position.set(0, 0.25, 0)
}

export function buildSpacecraftModel(
  ctx: SpacecraftModelContext,
  data: SpacecraftData,
  isActive: boolean,
): BuiltSpacecraftModel {
  const material = new THREE.MeshStandardMaterial({
    color: data.color,
    roughness: 0.35,
    metalness: 0.5,
  })
  const goldFoil = new THREE.MeshStandardMaterial({
    color: 0xffd700,
    roughness: 0.25,
    metalness: 0.65,
  })
  const silverFoil = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.28,
    metalness: 0.55,
  })
  const panelMat = new THREE.MeshStandardMaterial({
    color: 0x2563eb,
    metalness: 0.45,
    roughness: 0.25,
  })

  ctx.materials.push(material, goldFoil, silverFoil, panelMat)

  const name = data.name
  if (name.includes('ISS')) {
    buildIssModel(ctx, silverFoil, panelMat)
  } else if (name.includes('Hubble')) {
    buildHubbleModel(ctx, silverFoil, panelMat)
  } else if (name.includes('Voyager')) {
    buildVoyagerModel(ctx, material, goldFoil)
  } else if (name.includes('James Webb')) {
    buildJwstModel(ctx, silverFoil, goldFoil)
  } else if (name.includes('Cassini')) {
    buildCassiniModel(ctx, material, goldFoil)
  } else if (name.includes('Sputnik')) {
    buildSputnikModel(ctx, silverFoil)
  } else if (name.includes('Apollo')) {
    buildApolloModel(ctx, silverFoil, material, goldFoil)
  } else {
    const geo = new THREE.BoxGeometry(0.2, 0.2, 0.2)
    ctx.mesh.add(new THREE.Mesh(geo, material))
  }

  mergeStaticSubMeshes(ctx)

  // Active telemetry beacon / navigation strobe indicator
  const beaconMaterial = new THREE.MeshBasicMaterial({
    color: isActive ? 0x38bdf8 : 0xf59e0b,
    transparent: true,
    opacity: 0.85,
  })
  ctx.materials.push(beaconMaterial)
  const beaconMesh = new THREE.Mesh(getSharedBeaconGeometry(), beaconMaterial)
  configureBeaconTransform(name, beaconMesh)
  ctx.mesh.add(beaconMesh)

  const subMeshes: THREE.Mesh[] = []
  ctx.mesh.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      // Disable shadow cubemap casting by default on tiny (<0.5 unit) spacecraft parts;
      // enabled dynamically when the camera focuses on this spacecraft.
      child.castShadow = false
      child.receiveShadow = false
      subMeshes.push(child)
    }
  })

  return { beaconMesh, beaconMaterial, subMeshes }
}
