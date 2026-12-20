import type * as THREE from 'three'

import type { CelestialBody } from '../../CelestialBody'
import type { Comet } from '../../Comet'
import type { Spacecraft } from '../../Spacecraft'
import type { SceneTarget } from '../SceneTypes'
import { getSpacecraftParentBody } from './SceneBodyLookup'

export interface BeltRotationState {
  lastAsteroidBeltRotY: number
  lastKuiperBeltRotY: number
}

export interface ShadowScheduleState {
  shadowFrameCounter: number
  lastShadowSimTime: number
  lastShadowCasterMask: number
}

export interface SyncBeltsParams {
  beltState: BeltRotationState
  asteroidBelt: THREE.InstancedMesh | null
  kuiperBelt: THREE.InstancedMesh | null
  showAsteroids: boolean
  showKuiperBelt: boolean
  simTimePassed: number
  forceMatrix: boolean
}

export interface SyncEphemerisBodiesParams {
  scene: THREE.Scene
  planets: CelestialBody[]
  comets: Comet[]
  spacecrafts: Spacecraft[]
  showComets: boolean
  showSpacecrafts: boolean
  simDate: Date
  simTimePassed: number
  beltState: BeltRotationState
  asteroidBelt: THREE.InstancedMesh | null
  kuiperBelt: THREE.InstancedMesh | null
  showAsteroids: boolean
  showKuiperBelt: boolean
}

export interface RefreshLODsParams {
  camera: THREE.PerspectiveCamera | undefined
  planets: CelestialBody[]
  comets: Comet[]
  spacecrafts: Spacecraft[]
  focusedBody: SceneTarget | null
  surfaceViewBody: CelestialBody | null
  showComets: boolean
  showSpacecrafts: boolean
}

export interface ShadowScheduleParams {
  renderer: THREE.WebGLRenderer | undefined
  planets: CelestialBody[]
  spacecrafts: Spacecraft[]
  focusedBody: SceneTarget | null
  simTimePassed: number
  state: ShadowScheduleState
}

const TWO_PI = Math.PI * 2
const ASTEROID_BELT_SPEED = 0.05
const KUIPER_BELT_SPEED = 0.01

function syncSingleBelt(
  belt: THREE.InstancedMesh | null,
  lastRotY: number,
  speed: number,
  simTimePassed: number,
  visibleOrForced: boolean,
  forceMatrix: boolean,
): number {
  if (!belt || !visibleOrForced) {
    return lastRotY
  }
  const nextRotY = (((speed * simTimePassed) % TWO_PI) + TWO_PI) % TWO_PI
  belt.rotation.y = nextRotY
  if (forceMatrix || Math.abs(nextRotY - lastRotY) >= 1e-4) {
    belt.updateMatrix?.()
    belt.updateMatrixWorld?.(true)
    return nextRotY
  }
  return lastRotY
}

export function syncBeltsState(params: SyncBeltsParams): void {
  const {
    beltState,
    asteroidBelt,
    kuiperBelt,
    showAsteroids,
    showKuiperBelt,
    simTimePassed,
    forceMatrix,
  } = params
  beltState.lastAsteroidBeltRotY = syncSingleBelt(
    asteroidBelt,
    beltState.lastAsteroidBeltRotY,
    ASTEROID_BELT_SPEED,
    simTimePassed,
    forceMatrix || showAsteroids,
    forceMatrix,
  )
  beltState.lastKuiperBeltRotY = syncSingleBelt(
    kuiperBelt,
    beltState.lastKuiperBeltRotY,
    KUIPER_BELT_SPEED,
    simTimePassed,
    forceMatrix || showKuiperBelt,
    forceMatrix,
  )
}

export function syncSceneEphemerisBodies(params: SyncEphemerisBodiesParams): void {
  const {
    scene,
    planets,
    comets,
    spacecrafts,
    showComets,
    showSpacecrafts,
    simDate,
    simTimePassed,
    beltState,
    asteroidBelt,
    kuiperBelt,
    showAsteroids,
    showKuiperBelt,
  } = params

  planets.forEach((planet) => {
    planet.update(0, simTimePassed, 0, true)
  })
  comets.forEach((comet) => {
    comet.update(0, simTimePassed, 0)
    if (!showComets) {
      if (comet.mesh) {
        comet.mesh.visible = false
      }
      if (comet.orbitLine) {
        comet.orbitLine.visible = false
      }
      if (comet.tailParticles) {
        comet.tailParticles.visible = false
      }
    }
  })
  spacecrafts.forEach((sc) => {
    sc.update(0, simTimePassed, simDate, 0)
    if (!showSpacecrafts) {
      if (typeof sc.setSpacecraftVisible === 'function') {
        sc.setSpacecraftVisible(false)
      } else {
        if (sc.mesh) {
          sc.mesh.visible = false
        }
        if (sc.orbitLine) {
          sc.orbitLine.visible = false
        }
      }
    }
  })
  syncBeltsState({
    beltState,
    asteroidBelt,
    kuiperBelt,
    showAsteroids,
    showKuiperBelt,
    simTimePassed,
    forceMatrix: true,
  })
  scene.updateMatrixWorld?.(true)
}

export function refreshSceneLODs(params: RefreshLODsParams): void {
  const {
    camera,
    planets,
    comets,
    spacecrafts,
    focusedBody,
    surfaceViewBody,
    showComets,
    showSpacecrafts,
  } = params

  if (!camera) {
    return
  }
  const camPos = camera.position
  const focusedSpacecraftParent = getSpacecraftParentBody(focusedBody, spacecrafts)

  for (let i = 0; i < planets.length; i++) {
    const planet = planets[i]
    const moons = Array.isArray(planet.moons) ? planet.moons : null
    planet.hasShadowCastingChild =
      focusedSpacecraftParent !== null &&
      (focusedSpacecraftParent === planet ||
        (moons !== null && moons.includes(focusedSpacecraftParent)))
    const isFocused =
      focusedBody === planet ||
      surfaceViewBody === planet ||
      planet.hasShadowCastingChild ||
      (moons !== null &&
        ((focusedBody !== null && moons.includes(focusedBody as CelestialBody)) ||
          (surfaceViewBody !== null && moons.includes(surfaceViewBody))))
    planet.updateLOD?.(camPos, isFocused)
  }

  if (showComets) {
    for (let i = 0; i < comets.length; i++) {
      const comet = comets[i]
      comet.updateLOD?.(camPos, focusedBody === comet)
    }
  }
  if (showSpacecrafts) {
    for (let i = 0; i < spacecrafts.length; i++) {
      const sc = spacecrafts[i]
      sc.updateLOD?.(camPos, focusedBody === sc)
    }
  }
}

export function updatePointLightShadowSchedule(params: ShadowScheduleParams): void {
  const { renderer, planets, spacecrafts, focusedBody, simTimePassed, state } = params
  if (!renderer?.shadowMap) {
    return
  }

  let casterMask = 0
  let hasMoonShadowCaster = false
  const planetCount = Math.min(12, planets.length)
  for (let i = 0; i < planetCount; i++) {
    const p = planets[i]
    if (p.mesh?.castShadow) {
      casterMask |= 1 << i
    }
    const moons = p.moons
    if (Array.isArray(moons)) {
      for (let m = 0; m < moons.length; m++) {
        if (moons[m]?.mesh?.castShadow) {
          casterMask |= 1 << (i + 12)
          hasMoonShadowCaster = true
          break
        }
      }
    }
  }
  const isSpacecraftShadowCaster = Boolean(
    focusedBody && spacecrafts.includes(focusedBody as Spacecraft),
  )
  if (isSpacecraftShadowCaster) {
    casterMask |= 1 << 28
  }

  const hasFastShadowCaster = hasMoonShadowCaster || isSpacecraftShadowCaster
  const shadowSimThreshold = isSpacecraftShadowCaster ? 2e-5 : hasMoonShadowCaster ? 1.2e-4 : 0.008
  const casterMaskChanged = casterMask !== state.lastShadowCasterMask
  const isFirstShadowPass = Number.isNaN(state.lastShadowSimTime)
  const simMovedEnough =
    isFirstShadowPass || Math.abs(simTimePassed - state.lastShadowSimTime) >= shadowSimThreshold

  state.shadowFrameCounter++
  const minFrameInterval = hasFastShadowCaster ? 2 : 4
  if (
    casterMaskChanged ||
    isFirstShadowPass ||
    (simMovedEnough && state.shadowFrameCounter >= minFrameInterval)
  ) {
    renderer.shadowMap.needsUpdate = true
    state.lastShadowSimTime = simTimePassed
    state.lastShadowCasterMask = casterMask
    state.shadowFrameCounter = 0
  }
}
