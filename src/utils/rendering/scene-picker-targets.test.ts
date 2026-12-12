import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import { collectScenePickTargets, type ScenePickerSceneContext } from './scene-picker-targets'

describe('scene-picker-targets', () => {
  it('collects visible planets, Sun, rings, clouds, labels, moons, comets, spacecraft, stars, and constellations while respecting visibility toggles', () => {
    const sunMesh = new THREE.Mesh()
    const earthMesh = new THREE.Mesh()
    const cloudMesh = new THREE.Mesh()
    const ringMesh = new THREE.Mesh()
    const labelSprite = new THREE.Sprite()
    const moonMesh = new THREE.Mesh()
    const moonLabel = new THREE.Sprite()
    const plutoMesh = new THREE.Mesh()
    const hiddenOrbit = new THREE.Group()
    hiddenOrbit.visible = false
    const hiddenMarsMesh = new THREE.Mesh()

    const cometMesh = new THREE.Mesh()
    const scMesh = new THREE.Mesh()
    const scMarker = new THREE.Sprite()
    const hiddenScBase = new THREE.Group()
    hiddenScBase.visible = false
    const hiddenScMesh = new THREE.Mesh()

    const starMesh = new THREE.Mesh()
    starMesh.userData = { name: 'Vega' }
    const unnamedStar = new THREE.Mesh()
    const constellationMesh = new THREE.Mesh()
    constellationMesh.userData = { name: 'Lyra' }

    const sm: ScenePickerSceneContext = {
      planets: [
        {
          data: {
            name: 'Sun',
            radius: 10,
            distance: 0,
            period: 0,
            color: 0xffffff,
            description: '',
            imageUrl: '',
          },
          mesh: sunMesh,
        },
        {
          data: {
            name: 'Earth',
            radius: 1,
            distance: 150,
            period: 365,
            color: 0x3b82f6,
            description: '',
            imageUrl: '',
          },
          mesh: earthMesh,
          cloudMesh,
          labelSprite,
          ringMeshes: [ringMesh],
          moons: [
            {
              data: { name: 'Moon', radius: 0.3, distance: 5, period: 27, color: 0xcccccc },
              mesh: moonMesh,
              labelSprite: moonLabel,
            },
            {
              data: { name: 'HiddenMoon', radius: 0.1, distance: 8, period: 30, color: 0x999999 },
              mesh: new THREE.Mesh(),
              orbitGroup: hiddenOrbit,
            },
          ],
        },
        {
          data: {
            name: 'Pluto',
            radius: 0.2,
            distance: 5900,
            period: 90560,
            color: 0xaaaaaa,
            description: '',
            imageUrl: '',
            isDwarfPlanet: true,
          },
          mesh: plutoMesh,
        },
        {
          data: {
            name: 'Mars',
            radius: 0.5,
            distance: 228,
            period: 687,
            color: 0xff0000,
            description: '',
            imageUrl: '',
          },
          mesh: hiddenMarsMesh,
          orbitGroup: hiddenOrbit,
        },
      ],
      comets: [
        {
          data: {
            name: 'Halley',
            radius: 0.4,
            semiMajorAxis: 300,
            eccentricity: 0.9,
            period: 75,
            inclination: 162,
            argumentOfPeriapsis: 111,
            color: 0x67e8f9,
          },
          mesh: cometMesh,
        },
      ],
      spacecrafts: [
        {
          data: { name: 'Voyager 1', distance: 1000, period: 0, color: 0xffffff },
          mesh: scMesh,
          markerSprite: scMarker,
        },
        {
          data: { name: 'HiddenProbe', distance: 500, period: 0, color: 0xffffff },
          mesh: hiddenScMesh,
          baseGroup: hiddenScBase,
        },
      ],
      starMeshes: [starMesh, unnamedStar],
      constellationManager: {
        isVisible: true,
        getInteractableObjects: () => [constellationMesh],
      },
      showDwarfPlanets: false,
      showMoons: true,
      showComets: true,
      showSpacecrafts: true,
      showConstellations: true,
    }

    const registered: Array<{
      obj: THREE.Object3D | null | undefined
      kind: string
      name: string
    }> = []
    const register = vi.fn((obj, kind, name) => {
      if (obj) {
        registered.push({ obj, kind, name })
      }
    })

    collectScenePickTargets(sm, register)

    expect(registered.some((r) => r.name === 'Sun' && r.kind === 'star')).toBe(true)
    expect(registered.filter((r) => r.name === 'Earth').length).toBe(4) // mesh, cloud, label, ring
    expect(registered.filter((r) => r.name === 'Moon').length).toBe(2) // mesh, label
    expect(registered.some((r) => r.name === 'HiddenMoon')).toBe(false)
    expect(registered.some((r) => r.name === 'Pluto')).toBe(false)
    expect(registered.some((r) => r.name === 'Mars')).toBe(false)
    expect(registered.some((r) => r.name === 'Halley')).toBe(true)
    expect(registered.filter((r) => r.name === 'Voyager 1').length).toBe(2)
    expect(registered.some((r) => r.name === 'HiddenProbe')).toBe(false)
    expect(registered.some((r) => r.name === 'Vega')).toBe(true)
    expect(registered.some((r) => r.name === 'Lyra')).toBe(true)

    // Toggling off moons, comets, spacecrafts, and constellations omits them cleanly
    registered.length = 0
    collectScenePickTargets(
      {
        ...sm,
        showMoons: false,
        showComets: false,
        showSpacecrafts: false,
        showConstellations: false,
      },
      register,
    )
    expect(registered.some((r) => r.kind === 'moon')).toBe(false)
    expect(registered.some((r) => r.kind === 'comet')).toBe(false)
    expect(registered.some((r) => r.kind === 'spacecraft')).toBe(false)
    expect(registered.some((r) => r.kind === 'constellation')).toBe(false)
  })
})
