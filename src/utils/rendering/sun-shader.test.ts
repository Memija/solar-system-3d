import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { fragmentShader, vertexShader } from './sun-shader'

describe('SunShader', () => {
  it('should export vertexShader string with logarithmic depth buffer support', () => {
    expect(typeof vertexShader).toBe('string')
    expect(vertexShader.length).toBeGreaterThan(0)
    expect(vertexShader).toContain('void main()')
    expect(vertexShader).toContain('#include <common>')
    expect(vertexShader).toContain('#include <logdepthbuf_pars_vertex>')
    expect(vertexShader).toContain('#include <logdepthbuf_vertex>')

    const glPosIndex = vertexShader.indexOf('gl_Position =')
    const logDepthIndex = vertexShader.indexOf('#include <logdepthbuf_vertex>')
    expect(glPosIndex).toBeGreaterThan(-1)
    expect(logDepthIndex).toBeGreaterThan(glPosIndex)

    const includes = [...vertexShader.matchAll(/#include <(\w+)>/g)].map((m) => m[1])
    for (const chunkName of includes) {
      expect(THREE.ShaderChunk[chunkName as keyof typeof THREE.ShaderChunk]).toBeDefined()
    }
  })

  it('should export opaque fragmentShader string with logarithmic depth buffer support', () => {
    expect(typeof fragmentShader).toBe('string')
    expect(fragmentShader.length).toBeGreaterThan(0)
    expect(fragmentShader).toContain('void main()')
    expect(fragmentShader).toContain('float noise3D(vec3 p)')
    expect(fragmentShader).toContain('vec3 grad3(vec3 cell)')
    expect(fragmentShader).not.toContain('snoise')
    expect(fragmentShader).not.toContain('Ashima')
    expect(fragmentShader).not.toContain('vUv')
    expect(vertexShader).not.toContain('vUv')
    expect(fragmentShader).toContain('#include <logdepthbuf_pars_fragment>')
    expect(fragmentShader).toContain('#include <logdepthbuf_fragment>')
    expect(fragmentShader).toContain('gl_FragColor = vec4(finalColor, 1.0);')

    const includes = [...fragmentShader.matchAll(/#include <(\w+)>/g)].map((m) => m[1])
    for (const chunkName of includes) {
      expect(THREE.ShaderChunk[chunkName as keyof typeof THREE.ShaderChunk]).toBeDefined()
    }
  })
})
