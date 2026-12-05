import type * as THREE from 'three'

import { CometDataList, SolarSystemData, SpacecraftDataList } from '../../../data/solar-system-data'
import { CelestialBody } from '../CelestialBody'
import { Comet } from '../Comet'
import { Spacecraft } from '../Spacecraft'
import type { SceneTarget } from './SceneTypes'

export interface SpacecraftParentLike {
  data?: { name?: string; radius?: number; displayRadius?: number }
  isMoon?: boolean
  orbitGroup?: THREE.Group
  moons?: CelestialBody[]
}

export interface CreateSpacecraftsParams {
  scene: THREE.Scene
  planets: CelestialBody[]
  getEnvironmentMap: () => THREE.Texture | null
  getPlanetPositionAtDate: (bodyName: string, dateMs: number, out: THREE.Vector3) => boolean
  onModelBuilt?: () => void
}

export function findCelestialBodyByName(
  planets: CelestialBody[],
  name: string,
): CelestialBody | undefined {
  let target: CelestialBody | undefined

  const findTarget = (body: CelestialBody) => {
    if (body.data?.name === name) {
      target = body
    }
    body.moons?.forEach(findTarget)
  }

  planets.forEach(findTarget)
  return target
}

export function findSceneTargetByName(
  planets: CelestialBody[],
  comets: Comet[],
  spacecrafts: Spacecraft[],
  name: string,
): SceneTarget | undefined {
  const body = findCelestialBodyByName(planets, name)
  if (body) {
    return body
  }
  return comets.find((c) => c.data?.name === name) || spacecrafts.find((s) => s.data?.name === name)
}

export function getSpacecraftParentBody(
  target: SceneTarget | null,
  spacecrafts: Spacecraft[],
): CelestialBody | null {
  if (!target || !spacecrafts.includes(target as Spacecraft)) {
    return null
  }
  const sc = target as Spacecraft
  return (sc.parentCelestialBody as CelestialBody | undefined) ?? null
}

export function getSpacecraftFallbackName(sc: Spacecraft): string {
  const parent = sc.parentCelestialBody as SpacecraftParentLike | undefined
  return parent?.data?.name || sc.data?.targetBody || 'Earth'
}

export function isUnlaunchedSpacecraft(
  target: SceneTarget | null | undefined,
  spacecrafts: Spacecraft[],
): target is Spacecraft {
  return Boolean(
    target &&
    spacecrafts.includes(target as Spacecraft) &&
    (target as Spacecraft).baseGroup &&
    !(target as Spacecraft).baseGroup.visible,
  )
}

export function resolveTargetWorldPosition(
  target: SceneTarget | null | undefined,
  out: THREE.Vector3,
): void {
  if (!target) {
    out.set(0, 0, 0)
    return
  }
  if ('ensureTransformUpToDate' in target) {
    target.ensureTransformUpToDate?.()
  }
  if (target.mesh) {
    target.mesh.updateWorldMatrix?.(true, false)
    target.mesh.getWorldPosition(out)
  } else if (target.orbitGroup) {
    target.orbitGroup.updateWorldMatrix?.(true, false)
    target.orbitGroup.getWorldPosition(out)
  } else {
    out.set(0, 0, 0)
  }
}

export function getTargetVisualMetrics(
  target: SceneTarget,
  realisticDistances: boolean,
): {
  hasCustomVisualRadius: boolean
  hasRadius: boolean
  scale: number
  visualRadius: number
} {
  const hasCustomVisualRadius = typeof (target as Spacecraft).getVisualRadius === 'function'
  const hasRadius = Boolean(
    target.data && 'radius' in target.data && typeof target.data.radius === 'number',
  )
  const scale =
    'tiltGroup' in target && target.tiltGroup
      ? target.tiltGroup.scale?.x || 1.0
      : target.mesh?.scale?.x || 1.0
  const rawRadius = hasRadius && target.data && 'radius' in target.data ? target.data.radius : 0.5
  const visualRadius = hasCustomVisualRadius
    ? (target as Spacecraft).getVisualRadius()
    : hasRadius
      ? rawRadius * scale
      : 0.5 * (realisticDistances ? 0.005 : 1.0)

  return { hasCustomVisualRadius, hasRadius, scale, visualRadius }
}

export function clearSpacecraftFocusedPreviews(
  spacecrafts: Spacecraft[],
  simTimePassed: number,
  simDate: Date,
  except?: Spacecraft,
): void {
  spacecrafts.forEach((sc) => {
    if (sc !== except && sc.isFocusedPreview) {
      sc.setFocusedPreview?.(false)
      sc.update(0, simTimePassed, simDate, 0)
    }
  })
}

export function createScenePlanets(scene: THREE.Scene): CelestialBody[] {
  const planets: CelestialBody[] = []
  SolarSystemData.forEach((data) => {
    planets.push(new CelestialBody(data, scene))
  })
  return planets
}

export function createSceneComets(scene: THREE.Scene): Comet[] {
  const comets: Comet[] = []
  CometDataList.forEach((data) => {
    comets.push(new Comet(data, scene))
  })
  return comets
}

export function createSceneSpacecrafts(params: CreateSpacecraftsParams): Spacecraft[] {
  const { scene, planets, getEnvironmentMap, getPlanetPositionAtDate, onModelBuilt } = params
  const earthBody = planets.find((p) => p.data.name === 'Earth')
  const spacecrafts: Spacecraft[] = []

  SpacecraftDataList.forEach((data) => {
    let parentObject: THREE.Object3D = scene
    let matchedTargetBody: CelestialBody | undefined

    // Escaping interstellar probes (Voyager 1 & 2) are parented heliocentrically to the scene
    // rather than remaining stuck orbiting schematic Earth.
    if (data.targetBody && !data.escaping) {
      let targetBody = planets.find((p) => p.data.name === data.targetBody)

      if (!targetBody) {
        for (const planet of planets) {
          const moon = planet.moons.find((m) => m.data.name === data.targetBody)
          if (moon) {
            targetBody = moon
            break
          }
        }
      }

      if (targetBody) {
        targetBody.hasAttachedChildren = true
        matchedTargetBody = targetBody
        parentObject = targetBody.orbitGroup
      }
    }

    const targetRef = matchedTargetBody
    const spacecraft = new Spacecraft(data, parentObject, {
      lazyModel: true,
      getEnvironmentMap,
      onModelBuilt,
      getEarthWorldPosition: earthBody
        ? (out: THREE.Vector3) => {
            earthBody.ensureTransformUpToDate?.()
            earthBody.orbitGroup.updateWorldMatrix?.(true, false)
            earthBody.orbitGroup.getWorldPosition(out)
            return true
          }
        : undefined,
      getEarthPositionAtDate: (dateMs: number, out: THREE.Vector3) =>
        getPlanetPositionAtDate('Earth', dateMs, out),
      getBodyPositionAtDate: (bodyName: string, dateMs: number, out: THREE.Vector3) =>
        getPlanetPositionAtDate(bodyName, dateMs, out),
      getTargetBodyWorldPosition: targetRef
        ? (out: THREE.Vector3) => {
            targetRef.ensureTransformUpToDate?.()
            targetRef.orbitGroup.updateWorldMatrix?.(true, false)
            targetRef.orbitGroup.getWorldPosition(out)
            return true
          }
        : undefined,
      getTargetPositionAtDate:
        targetRef && !targetRef.isMoon
          ? (dateMs: number, out: THREE.Vector3) =>
              getPlanetPositionAtDate(targetRef.data.name, dateMs, out)
          : undefined,
    })
    spacecraft.parentCelestialBody = matchedTargetBody
    spacecrafts.push(spacecraft)
  })

  return spacecrafts
}
