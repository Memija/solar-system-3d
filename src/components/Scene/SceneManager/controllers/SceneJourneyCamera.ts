import * as THREE from 'three'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'

import type { CelestialBody } from '../../CelestialBody'
import type { SpacecraftParentLike } from '../astronomy/SceneBodyLookup'
import type { SpacecraftJourneyState } from '../SceneTypes'

const vJourneyPos = new THREE.Vector3()
const vJourneyTarget = new THREE.Vector3()
const vJourneyOffset = new THREE.Vector3()
const vJourneyEarth = new THREE.Vector3()
const vJourneyDesiredCam = new THREE.Vector3()
const vDelta = new THREE.Vector3()

interface JourneyFraming {
  desiredDist: number
  elevRatio: number
  azOffset: number
}

export interface JourneyCameraParams {
  journey: SpacecraftJourneyState
  planets: CelestialBody[]
  camera: THREE.PerspectiveCamera
  controls: OrbitControls
  realisticDistances: boolean
  previousBodyPosition: THREE.Vector3 | null
  setPreviousBodyPosition: (pos: THREE.Vector3) => void
  rawDelta: number
  immediate: boolean
}

function blendTargetWithPlanet(
  planets: CelestialBody[],
  planetName: string,
  blendWeight: number,
  targetVec: THREE.Vector3,
): void {
  if (blendWeight <= 0.001) {
    return
  }
  const body = planets.find((pl) => pl.data.name === planetName)
  if (!body) {
    return
  }
  body.orbitGroup.updateWorldMatrix?.(true, false)
  body.orbitGroup.getWorldPosition(vJourneyEarth)
  targetVec.lerp(vJourneyEarth, blendWeight)
}

function computeJourneyFraming(
  journey: SpacecraftJourneyState,
  planets: CelestialBody[],
  realisticDistances: boolean,
  p: number,
  closeDist: number,
): JourneyFraming {
  const sc = journey.spacecraft
  const name = sc.data.name
  const bell = Math.sin(p * Math.PI)

  if (name.includes('Apollo 11')) {
    if (sc.isInTransit) {
      const tBell = Math.sin(sc.transitProgress * Math.PI)
      blendTargetWithPlanet(planets, 'Earth', 0.28 * tBell, vJourneyTarget)
      return {
        desiredDist: realisticDistances ? 0.045 + 0.24 * tBell : 6.2 + 8.0 * tBell,
        elevRatio: 0.44 + 0.16 * tBell,
        azOffset: 0.72,
      }
    }
    const parentBody = sc.parentCelestialBody as SpacecraftParentLike | undefined
    if (parentBody?.orbitGroup) {
      parentBody.orbitGroup.updateWorldMatrix?.(true, false)
      parentBody.orbitGroup.getWorldPosition(vJourneyEarth)
      vJourneyTarget.copy(vJourneyEarth)
    }
    return {
      desiredDist: realisticDistances ? 0.045 : 4.2,
      elevRatio: 0.4,
      azOffset: 0.72,
    }
  }

  if (name.includes('Cassini')) {
    if (sc.isInTransit) {
      const tBell = Math.sin(sc.transitProgress * Math.PI)
      return {
        desiredDist: realisticDistances
          ? 0.06 + 720 * Math.pow(tBell, 0.85)
          : 5.8 + 218 * Math.pow(tBell, 0.85),
        elevRatio: 0.36 + 0.34 * tBell,
        azOffset: 0.72 + 0.35 * tBell,
      }
    }
    const postU = Math.max(
      0,
      Math.min(1, (p - journey.splitProgress) / Math.max(0.05, 1 - journey.splitProgress)),
    )
    // Anchor camera calmly on Saturn while Cassini orbits, then swoop in for final close-up
    const hostBlend = postU < 0.72 ? 1.0 : Math.max(0, 1 - (postU - 0.72) / 0.28)
    const hostSmooth = hostBlend * hostBlend * (3 - 2 * hostBlend)
    blendTargetWithPlanet(planets, 'Saturn', hostSmooth, vJourneyTarget)
    const saturnFrame = realisticDistances ? 0.22 : 34
    return {
      desiredDist: closeDist + (saturnFrame - closeDist) * hostSmooth,
      elevRatio: 0.42,
      azOffset: 0.72,
    }
  }

  if (sc.data.escaping) {
    const radial = vJourneyPos.length()
    const wideSpan = realisticDistances
      ? Math.min(radial * 0.26, 3200)
      : Math.min(radial * 0.44, 460)
    const launchDist = realisticDistances ? 0.05 : 6.0
    const baseDist = launchDist * (1 - p) + closeDist * p
    return {
      desiredDist: Math.max(closeDist, baseDist + wideSpan * Math.pow(bell, 0.75)),
      elevRatio: 0.36 + 0.3 * bell,
      azOffset: 0.72 + 0.45 * bell,
    }
  }

  if (name.includes('James Webb')) {
    const hostBlend = p < 0.72 ? Math.sin(Math.min(1, p / 0.72) * Math.PI) : 0
    blendTargetWithPlanet(planets, 'Earth', 0.45 * hostBlend, vJourneyTarget)
    const wideDist = realisticDistances ? Math.max(0.16, closeDist * 6) : 8.2
    return {
      desiredDist: closeDist + (wideDist - closeDist) * Math.pow(bell, 0.65),
      elevRatio: 0.4 + 0.14 * bell,
      azOffset: 0.72,
    }
  }

  // Earth orbiters (ISS, Hubble, Sputnik 1): anchor look-at calmly on Earth during orbital cruise
  // so Earth stays rock-steady with zero dizzy camera wobble, then glide smoothly in to spacecraft close-up.
  let hostWeight = 1.0
  if (p < 0.12) {
    hostWeight = 0.35 + 0.65 * (p / 0.12)
  } else if (p > 0.78) {
    hostWeight = Math.max(0, 1 - (p - 0.78) / 0.22)
  }
  const hostSmooth = hostWeight * hostWeight * (3 - 2 * hostWeight)
  blendTargetWithPlanet(planets, 'Earth', hostSmooth, vJourneyTarget)
  const wideDist = realisticDistances ? Math.max(0.055, closeDist * 4.5) : 7.4
  return {
    desiredDist: closeDist + (wideDist - closeDist) * hostSmooth,
    elevRatio: 0.38 + 0.1 * hostSmooth,
    azOffset: 0.72 + 0.35 * p,
  }
}

export function applyJourneyCamera(params: JourneyCameraParams): void {
  const {
    journey,
    planets,
    camera,
    controls,
    realisticDistances,
    previousBodyPosition,
    setPreviousBodyPosition,
    rawDelta,
    immediate,
  } = params
  const sc = journey.spacecraft
  if (!sc?.mesh || !camera || !controls) {
    return
  }

  sc.mesh.updateWorldMatrix?.(true, false)
  sc.mesh.getWorldPosition(vJourneyPos)

  const p = Math.max(0, Math.min(1, journey.progress))
  const closeDist = Math.max(realisticDistances ? 0.015 : 1.8, sc.getVisualRadius() * 4.8)

  vJourneyTarget.copy(vJourneyPos)

  const { desiredDist, elevRatio, azOffset } = computeJourneyFraming(
    journey,
    planets,
    realisticDistances,
    p,
    closeDist,
  )

  const planarDistSq = vJourneyTarget.x * vJourneyTarget.x + vJourneyTarget.z * vJourneyTarget.z
  if (planarDistSq > 1e-4) {
    const invLen = 1 / Math.sqrt(planarDistSq)
    const toSunX = -vJourneyTarget.x * invLen
    const toSunZ = -vJourneyTarget.z * invLen
    const cosA = Math.cos(azOffset)
    const sinA = Math.sin(azOffset)
    const dirX = toSunX * cosA - toSunZ * sinA
    const dirZ = toSunX * sinA + toSunZ * cosA
    vJourneyOffset.set(dirX * desiredDist, desiredDist * elevRatio, dirZ * desiredDist)
  } else {
    vJourneyOffset.set(desiredDist * 0.85, desiredDist * elevRatio, desiredDist * 0.85)
  }

  vJourneyDesiredCam.copy(vJourneyTarget).add(vJourneyOffset)

  if (immediate) {
    camera.position.copy(vJourneyDesiredCam)
    controls.target.copy(vJourneyTarget)
  } else {
    const alpha = 1 - Math.exp(-Math.max(rawDelta, 0.001) * 4.2)
    // Translate with the stabilized camera target (e.g. Earth/Saturn during orbit cruise) so orbiter motion never shakes the camera
    if (previousBodyPosition) {
      vDelta.copy(vJourneyTarget).sub(previousBodyPosition)
      camera.position.add(vDelta)
      controls.target.add(vDelta)
    }
    camera.position.lerp(vJourneyDesiredCam, alpha)
    controls.target.lerp(vJourneyTarget, alpha)
  }

  if (previousBodyPosition) {
    previousBodyPosition.copy(vJourneyTarget)
  } else {
    setPreviousBodyPosition(vJourneyTarget.clone())
  }
}
