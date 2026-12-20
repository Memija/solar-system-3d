import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import {
  applyCelestialDarksideShader,
  applyEarthCloudsShader,
  applyEarthDayNightShader,
  applyMoonEarthshineShader,
  ATMOSPHERE_FRAGMENT_SHADER,
  ATMOSPHERE_VERTEX_SHADER,
  AURORA_FRAGMENT_SHADER,
  AURORA_VERTEX_SHADER,
  CORONA_FRAGMENT_SHADER,
  CORONA_VERTEX_SHADER,
} from './CelestialShaders'

const makeStandardShader = (): THREE.WebGLProgramParametersWithUniforms =>
  ({
    uniforms: {},
    vertexShader: THREE.ShaderLib.standard.vertexShader,
    fragmentShader: THREE.ShaderLib.standard.fragmentShader,
  }) as unknown as THREE.WebGLProgramParametersWithUniforms

const mockRenderer = {} as THREE.WebGLRenderer

describe('CelestialShaders', () => {
  it('includes logarithmic depth chunks across aurora, corona, and atmosphere shaders', () => {
    for (const vert of [AURORA_VERTEX_SHADER, CORONA_VERTEX_SHADER, ATMOSPHERE_VERTEX_SHADER]) {
      expect(vert).toContain('#include <logdepthbuf_pars_vertex>')
      expect(vert).toContain('#include <logdepthbuf_vertex>')
    }
    for (const frag of [
      AURORA_FRAGMENT_SHADER,
      CORONA_FRAGMENT_SHADER,
      ATMOSPHERE_FRAGMENT_SHADER,
    ]) {
      expect(frag).toContain('#include <logdepthbuf_pars_fragment>')
      expect(frag).toContain('#include <logdepthbuf_fragment>')
    }
  })

  it('patches Earth day/night, Earth clouds, Moon Earthshine, and generic darkside standard shaders', () => {
    const nightTex = new THREE.Texture()
    const earthMat = new THREE.MeshStandardMaterial()
    applyEarthDayNightShader(earthMat, nightTex)
    expect(earthMat.customProgramCacheKey?.()).toBe('earth-day-night-v2')
    const earthShader = makeStandardShader()
    earthMat.onBeforeCompile(earthShader, mockRenderer)
    expect(earthShader.uniforms.tNightLights?.value).toBe(nightTex)
    expect(earthShader.fragmentShader).toContain('cityEmission')

    const cloudMat = new THREE.MeshStandardMaterial()
    applyEarthCloudsShader(cloudMat)
    expect(cloudMat.customProgramCacheKey?.()).toBe('earth-clouds-day-night-v1')
    const cloudShader = makeStandardShader()
    cloudMat.onBeforeCompile(cloudShader, mockRenderer)
    expect(cloudShader.fragmentShader).toContain('cloudSunsetTint')

    const moonMat = new THREE.MeshStandardMaterial()
    applyMoonEarthshineShader(moonMat)
    expect(moonMat.customProgramCacheKey?.()).toBe('moon-earthshine-v1')
    const moonShader = makeStandardShader()
    moonMat.onBeforeCompile(moonShader, mockRenderer)
    expect(moonShader.vertexShader).toContain('vMoonEarthDirView')
    expect(moonShader.fragmentShader).toContain('earthshineColor')

    const darkMat = new THREE.MeshStandardMaterial()
    applyCelestialDarksideShader(darkMat)
    expect(darkMat.customProgramCacheKey?.()).toBe('celestial-darkside-v1')
    const darkShader = makeStandardShader()
    darkMat.onBeforeCompile(darkShader, mockRenderer)
    expect(darkShader.fragmentShader).toContain('darkSideFill')

    nightTex.dispose()
    earthMat.dispose()
    cloudMat.dispose()
    moonMat.dispose()
    darkMat.dispose()
  })
})
