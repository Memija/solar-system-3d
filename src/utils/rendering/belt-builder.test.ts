import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import {
  buildAsteroidBelt,
  buildEclipticGrid,
  buildHabitableZone,
  buildKuiperBelt,
  buildStarfield,
} from './belt-builder'

describe('belt-builder & starfield-builder', () => {
  it('builds instanced asteroid and Kuiper belts with configured visibility and counts', () => {
    const scene = new THREE.Scene()
    const asteroidBelt = buildAsteroidBelt(scene, true)
    const kuiperBelt = buildKuiperBelt(scene, false)

    expect(asteroidBelt.count).toBe(2000)
    expect(asteroidBelt.visible).toBe(true)
    expect(scene.children).toContain(asteroidBelt)

    expect(kuiperBelt.count).toBe(2500)
    expect(kuiperBelt.visible).toBe(false)
    expect(scene.children).toContain(kuiperBelt)
  })

  it('builds habitable zone shader ring and ecliptic polar grid', () => {
    const scene = new THREE.Scene()
    const habitableZone = buildHabitableZone(scene, true)
    const grid = buildEclipticGrid(scene, false)

    expect(habitableZone.visible).toBe(true)
    expect(habitableZone.material).toBeInstanceOf(THREE.ShaderMaterial)
    expect(grid.visible).toBe(false)
    expect(scene.children).toContain(habitableZone)
    expect(scene.children).toContain(grid)
  })

  it('builds, updates, and disposes the deep-space starfield and major catalog stars', () => {
    const scene = new THREE.Scene()
    const renderer = new THREE.WebGLRenderer()
    const handle = buildStarfield(scene, renderer)

    expect(handle.skybox).toBeInstanceOf(THREE.Mesh)
    expect(handle.starPoints).toBeInstanceOf(THREE.Points)
    expect(handle.starMeshes.length).toBeGreaterThan(0)

    handle.update(0.5)
    handle.dispose()
    expect(handle.starMeshes.length).toBe(0)
  })
})
