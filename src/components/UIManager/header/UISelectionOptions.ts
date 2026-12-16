import { i18n } from '../../../i18n'
import type { CelestialModalData } from '../../../types'
import type { SceneManager } from '../../Scene/SceneManager'

export interface CelestialSelectOption {
  val: string
  text: string
}

export const CELESTIAL_CATEGORY_KEYS: ReadonlyArray<readonly [string, string]> = [
  ['Star', 'categories.star'],
  ['Planet', 'categories.planet'],
  ['Moon', 'categories.moon'],
  ['Constellation', 'categories.constellation'],
  ['Comet', 'categories.comet'],
  ['Spacecraft', 'categories.spacecraft'],
]

export function toModalData(
  userData: Record<string, unknown> | undefined,
): CelestialModalData | null {
  if (userData && typeof userData.name === 'string') {
    return userData as unknown as CelestialModalData
  }
  return null
}

export function collectBodyOptions(
  sm: SceneManager,
  selectedType: string,
): CelestialSelectOption[] {
  const options: CelestialSelectOption[] = []
  if (selectedType === 'Star') {
    if (sm.planets.find((p) => p.data.name === 'Sun')) {
      options.push({ val: 'Sun', text: i18n.getBodyName('Sun') })
    }
    sm.starMeshes.forEach((mesh) => {
      const starName = mesh.userData?.name
      if (typeof starName === 'string' && starName) {
        options.push({ val: starName, text: i18n.getStarName(starName) })
      }
    })
  } else if (selectedType === 'Planet') {
    sm.planets.forEach((planet) => {
      if (planet.data.name !== 'Sun') {
        options.push({ val: planet.data.name, text: i18n.getBodyName(planet.data.name) })
      }
    })
  } else if (selectedType === 'Moon') {
    sm.planets.forEach((planet) => {
      planet.moons?.forEach((moon) => {
        const moonName = i18n.getBodyName(moon.data.name)
        const planetName = i18n.getBodyName(planet.data.name)
        options.push({
          val: moon.data.name,
          text: `${moonName} ${i18n.t('ui.orbiting', { planet: planetName })}`,
        })
      })
    })
  } else if (selectedType === 'Constellation') {
    sm.constellationManager?.constellationMeshes.forEach((group) => {
      const name = group.userData?.name
      if (typeof name === 'string' && name) {
        options.push({ val: name, text: i18n.getConstellationName(name) })
      }
    })
  } else if (selectedType === 'Comet') {
    sm.comets.forEach((comet) => {
      options.push({ val: comet.data.name, text: i18n.getCometName(comet.data.name) })
    })
  } else if (selectedType === 'Spacecraft') {
    sm.spacecrafts.forEach((sc) => {
      options.push({ val: sc.data.name, text: i18n.getSpacecraftName(sc.data.name) })
    })
  }
  return options
}

export function resolveTargetType(
  sm: SceneManager,
  targetName: string,
  explicitType?: string,
): string {
  if (explicitType) {
    return explicitType
  }
  if (targetName === 'Sun' || sm.starMeshes.some((m) => m.userData?.name === targetName)) {
    return 'Star'
  }
  if (sm.planets.find((p) => p.data.name === targetName)) {
    return 'Planet'
  }
  if (sm.planets.some((p) => p.moons.find((m) => m.data.name === targetName))) {
    return 'Moon'
  }
  if (sm.constellationManager?.constellationMeshes.some((g) => g.userData?.name === targetName)) {
    return 'Constellation'
  }
  if (sm.comets.find((c) => c.data.name === targetName)) {
    return 'Comet'
  }
  if (sm.spacecrafts.find((s) => s.data.name === targetName)) {
    return 'Spacecraft'
  }
  return 'Planet'
}
