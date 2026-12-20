import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import type { CelestialBody } from '../../CelestialBody'
import type { Comet } from '../../Comet'
import type { Spacecraft } from '../../Spacecraft'
import {
  refreshSceneLODs,
  syncBeltsState,
  syncSceneEphemerisBodies,
  updatePointLightShadowSchedule,
} from './SceneEphemeris'

describe('SceneEphemeris', () => {
  it('rotates belts only when visible/forced and updates world matrices only past delta threshold', () => {
    const asteroidBelt = new THREE.InstancedMesh(
      new THREE.BoxGeometry(),
      new THREE.MeshBasicMaterial(),
      1,
    )
    const kuiperBelt = new THREE.InstancedMesh(
      new THREE.BoxGeometry(),
      new THREE.MeshBasicMaterial(),
      1,
    )
    const astMatrixSpy = vi.spyOn(asteroidBelt, 'updateMatrixWorld')
    const kuiMatrixSpy = vi.spyOn(kuiperBelt, 'updateMatrixWorld')
    const beltState = { lastAsteroidBeltRotY: 0, lastKuiperBeltRotY: 0 }

    // Hidden and not forced -> no update
    syncBeltsState({
      beltState,
      asteroidBelt,
      kuiperBelt,
      showAsteroids: false,
      showKuiperBelt: false,
      simTimePassed: 10,
      forceMatrix: false,
    })
    expect(astMatrixSpy).not.toHaveBeenCalled()
    expect(kuiMatrixSpy).not.toHaveBeenCalled()

    // Visible -> updates when rotation moves >= 1e-4
    syncBeltsState({
      beltState,
      asteroidBelt,
      kuiperBelt,
      showAsteroids: true,
      showKuiperBelt: true,
      simTimePassed: 10,
      forceMatrix: false,
    })
    expect(astMatrixSpy).toHaveBeenCalledTimes(1)
    expect(kuiMatrixSpy).toHaveBeenCalledTimes(1)

    // Tiny delta (< 1e-4) skips matrix rebuild unless forceMatrix is true
    syncBeltsState({
      beltState,
      asteroidBelt,
      kuiperBelt,
      showAsteroids: true,
      showKuiperBelt: true,
      simTimePassed: 10.0001,
      forceMatrix: false,
    })
    expect(astMatrixSpy).toHaveBeenCalledTimes(1)
    expect(kuiMatrixSpy).toHaveBeenCalledTimes(1)

    // forceMatrix = true updates hidden belts even with zero delta
    syncBeltsState({
      beltState,
      asteroidBelt,
      kuiperBelt,
      showAsteroids: false,
      showKuiperBelt: false,
      simTimePassed: 10.0001,
      forceMatrix: true,
    })
    expect(astMatrixSpy).toHaveBeenCalledTimes(2)
    expect(kuiMatrixSpy).toHaveBeenCalledTimes(2)
  })

  it('syncs ephemeris bodies and hides comets & spacecraft cleanly via setSpacecraftVisible or fallback', () => {
    const scene = new THREE.Scene()
    const planet = { update: vi.fn() } as unknown as CelestialBody
    const comet = {
      mesh: new THREE.Mesh(),
      orbitLine: new THREE.Line(),
      tailParticles: new THREE.Points(),
      update: vi.fn(),
    } as unknown as Comet
    const scWithSetter = {
      mesh: new THREE.Mesh(),
      orbitLine: new THREE.Line(),
      setSpacecraftVisible: vi.fn(),
      update: vi.fn(),
    } as unknown as Spacecraft
    const scFallback = {
      mesh: new THREE.Mesh(),
      orbitLine: new THREE.Line(),
      update: vi.fn(),
    } as unknown as Spacecraft

    const simDate = new Date(Date.UTC(2026, 0, 1))
    syncSceneEphemerisBodies({
      scene,
      planets: [planet],
      comets: [comet],
      spacecrafts: [scWithSetter, scFallback],
      showComets: false,
      showSpacecrafts: false,
      simDate,
      simTimePassed: 20,
      beltState: { lastAsteroidBeltRotY: 0, lastKuiperBeltRotY: 0 },
      asteroidBelt: null,
      kuiperBelt: null,
      showAsteroids: false,
      showKuiperBelt: false,
    })

    expect(planet.update).toHaveBeenCalledWith(0, 20, 0, true)
    expect(comet.mesh.visible).toBe(false)
    expect(comet.orbitLine!.visible).toBe(false)
    expect(comet.tailParticles!.visible).toBe(false)
    expect(scWithSetter.setSpacecraftVisible).toHaveBeenCalledWith(false)
    expect(scFallback.mesh.visible).toBe(false)
    expect(scFallback.orbitLine!.visible).toBe(false)
  })

  it('refreshes LODs and propagates shadow-casting child flag from focused spacecraft to parent planet', () => {
    const moon = { data: { name: 'Moon' } } as unknown as CelestialBody
    const earth = {
      data: { name: 'Earth' },
      moons: [moon],
      hasShadowCastingChild: false,
      updateLOD: vi.fn(),
    } as unknown as CelestialBody
    const mars = {
      data: { name: 'Mars' },
      moons: [],
      hasShadowCastingChild: false,
      updateLOD: vi.fn(),
    } as unknown as CelestialBody
    const comet = { updateLOD: vi.fn() } as unknown as Comet
    const apollo = {
      data: { name: 'Apollo 11' },
      parentCelestialBody: moon,
      updateLOD: vi.fn(),
    } as unknown as Spacecraft

    // Undefined camera returns early
    refreshSceneLODs({
      camera: undefined,
      planets: [earth, mars],
      comets: [comet],
      spacecrafts: [apollo],
      focusedBody: apollo,
      surfaceViewBody: null,
      showComets: true,
      showSpacecrafts: true,
    })
    expect(earth.updateLOD).not.toHaveBeenCalled()

    const camera = new THREE.PerspectiveCamera()
    refreshSceneLODs({
      camera,
      planets: [earth, mars],
      comets: [comet],
      spacecrafts: [apollo],
      focusedBody: apollo,
      surfaceViewBody: null,
      showComets: true,
      showSpacecrafts: true,
    })

    expect(earth.hasShadowCastingChild).toBe(true)
    expect(mars.hasShadowCastingChild).toBe(false)
    expect(earth.updateLOD).toHaveBeenCalledWith(camera.position, true)
    expect(mars.updateLOD).toHaveBeenCalledWith(camera.position, false)
    expect(comet.updateLOD).toHaveBeenCalledWith(camera.position, false)
    expect(apollo.updateLOD).toHaveBeenCalledWith(camera.position, true)

    // Standing in Surface View on a moon keeps its parent planet focused for LOD
    refreshSceneLODs({
      camera,
      planets: [earth, mars],
      comets: [comet],
      spacecrafts: [apollo],
      focusedBody: null,
      surfaceViewBody: moon,
      showComets: false,
      showSpacecrafts: false,
    })
    expect(earth.updateLOD).toHaveBeenLastCalledWith(camera.position, true)
    expect(mars.updateLOD).toHaveBeenLastCalledWith(camera.position, false)
  })

  it('schedules point-light shadow map redraws across planets, secondary moons, spacecraft, and null shadowMap', () => {
    const renderer = { shadowMap: { needsUpdate: false } } as unknown as THREE.WebGLRenderer
    const moon0Mesh = new THREE.Mesh()
    moon0Mesh.castShadow = false
    const moon1Mesh = new THREE.Mesh()
    moon1Mesh.castShadow = true
    const planetMesh = new THREE.Mesh()
    planetMesh.castShadow = true
    const earth = {
      mesh: planetMesh,
      moons: [{ mesh: moon0Mesh }, { mesh: moon1Mesh }],
    } as unknown as CelestialBody
    const sc = { data: { name: 'ISS' } } as unknown as Spacecraft
    const state = { shadowFrameCounter: 0, lastShadowSimTime: NaN, lastShadowCasterMask: -1 }

    // Guard when renderer or shadowMap is absent
    expect(() =>
      updatePointLightShadowSchedule({
        renderer: undefined,
        planets: [earth],
        spacecrafts: [sc],
        focusedBody: sc,
        simTimePassed: 10,
        state,
      }),
    ).not.toThrow()

    // First pass always triggers (and picks up secondary moon1Mesh shadow caster)
    updatePointLightShadowSchedule({
      renderer,
      planets: [earth],
      spacecrafts: [sc],
      focusedBody: sc,
      simTimePassed: 10,
      state,
    })
    expect(renderer.shadowMap.needsUpdate).toBe(true)
    expect(state.lastShadowSimTime).toBe(10)
    expect(state.lastShadowCasterMask & (1 << 12)).not.toBe(0)

    // Next frame (counter=1 < minFrameInterval=2) does not redraw even if sim moved
    renderer.shadowMap.needsUpdate = false
    updatePointLightShadowSchedule({
      renderer,
      planets: [earth],
      spacecrafts: [sc],
      focusedBody: sc,
      simTimePassed: 10.001,
      state,
    })
    expect(renderer.shadowMap.needsUpdate).toBe(false)

    // Second frame (counter=2 >= 2) triggers fast spacecraft shadow redraw
    updatePointLightShadowSchedule({
      renderer,
      planets: [earth],
      spacecrafts: [sc],
      focusedBody: sc,
      simTimePassed: 10.001,
      state,
    })
    expect(renderer.shadowMap.needsUpdate).toBe(true)

    // Caster mask change triggers immediate redraw even on counter=1
    renderer.shadowMap.needsUpdate = false
    moon1Mesh.castShadow = false
    updatePointLightShadowSchedule({
      renderer,
      planets: [earth],
      spacecrafts: [sc],
      focusedBody: null,
      simTimePassed: 10.001,
      state,
    })
    expect(renderer.shadowMap.needsUpdate).toBe(true)

    // Planet-only cadence requires 4 frames and >= 0.008 simTime delta
    renderer.shadowMap.needsUpdate = false
    for (let i = 0; i < 3; i++) {
      updatePointLightShadowSchedule({
        renderer,
        planets: [earth],
        spacecrafts: [sc],
        focusedBody: null,
        simTimePassed: 10.02,
        state,
      })
    }
    expect(renderer.shadowMap.needsUpdate).toBe(false)
    updatePointLightShadowSchedule({
      renderer,
      planets: [earth],
      spacecrafts: [sc],
      focusedBody: null,
      simTimePassed: 10.02,
      state,
    })
    expect(renderer.shadowMap.needsUpdate).toBe(true)
  })
})
