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

    // Tiny delta (< 1e-4) skips matrix rebuild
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
  })

  it('schedules point-light shadow map redraws based on caster mask changes and moon/spacecraft cadence', () => {
    const renderer = { shadowMap: { needsUpdate: false } } as unknown as THREE.WebGLRenderer
    const moonMesh = new THREE.Mesh()
    moonMesh.castShadow = true
    const planetMesh = new THREE.Mesh()
    planetMesh.castShadow = true
    const earth = { mesh: planetMesh, moons: [{ mesh: moonMesh }] } as unknown as CelestialBody
    const sc = { data: { name: 'ISS' } } as unknown as Spacecraft
    const state = { shadowFrameCounter: 0, lastShadowSimTime: NaN, lastShadowCasterMask: -1 }

    // First pass always triggers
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
    moonMesh.castShadow = false
    updatePointLightShadowSchedule({
      renderer,
      planets: [earth],
      spacecrafts: [sc],
      focusedBody: null,
      simTimePassed: 10.001,
      state,
    })
    expect(renderer.shadowMap.needsUpdate).toBe(true)
  })
})
