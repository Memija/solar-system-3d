import { beforeEach, describe, expect, it } from 'vitest'

import { i18n } from '../../../i18n'
import type { SceneManager } from '../../Scene/SceneManager'
import { collectBodyOptions, resolveTargetType, toModalData } from './UISelectionOptions'

function createMockSceneManager(): SceneManager {
  return {
    planets: [
      { data: { name: 'Sun' }, moons: [] },
      { data: { name: 'Earth' }, moons: [{ data: { name: 'Moon' } }] },
    ],
    starMeshes: [{ userData: { name: 'Sirius' } }],
    constellationManager: {
      constellationMeshes: [{ userData: { name: 'Orion' } }],
    },
    comets: [{ data: { name: "Halley's Comet" } }],
    spacecrafts: [{ data: { name: 'Voyager 1' } }],
  } as unknown as SceneManager
}

describe('UISelectionOptions', () => {
  beforeEach(() => {
    i18n.setLanguage('en')
  })

  it('validates userData into CelestialModalData safely', () => {
    expect(toModalData(undefined)).toBeNull()
    expect(toModalData({ name: 123 })).toBeNull()
    expect(toModalData({ name: 'Sirius' })).toEqual({ name: 'Sirius' })
  })

  it('collects localized body options across every celestial category', () => {
    const sm = createMockSceneManager()
    expect(collectBodyOptions(sm, 'Star').map((o) => o.val)).toEqual(['Sun', 'Sirius'])
    expect(collectBodyOptions(sm, 'Planet').map((o) => o.val)).toEqual(['Earth'])
    expect(collectBodyOptions(sm, 'Moon')).toEqual([{ val: 'Moon', text: 'Moon (orbiting Earth)' }])
    expect(collectBodyOptions(sm, 'Constellation').map((o) => o.val)).toEqual(['Orion'])
    expect(collectBodyOptions(sm, 'Comet').map((o) => o.val)).toEqual(["Halley's Comet"])
    expect(collectBodyOptions(sm, 'Spacecraft').map((o) => o.val)).toEqual(['Voyager 1'])
  })

  it('resolves target types automatically or respects explicit overrides', () => {
    const sm = createMockSceneManager()
    expect(resolveTargetType(sm, 'Earth', 'Custom')).toBe('Custom')
    expect(resolveTargetType(sm, 'Sun')).toBe('Star')
    expect(resolveTargetType(sm, 'Sirius')).toBe('Star')
    expect(resolveTargetType(sm, 'Earth')).toBe('Planet')
    expect(resolveTargetType(sm, 'Moon')).toBe('Moon')
    expect(resolveTargetType(sm, 'Orion')).toBe('Constellation')
    expect(resolveTargetType(sm, "Halley's Comet")).toBe('Comet')
    expect(resolveTargetType(sm, 'Voyager 1')).toBe('Spacecraft')
    expect(resolveTargetType(sm, 'UnknownWorld')).toBe('Planet')
  })
})
