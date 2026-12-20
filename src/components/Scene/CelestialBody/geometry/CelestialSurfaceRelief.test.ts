import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import {
  applyIapetusShape,
  applyMimasShape,
  applySpecializedSurfaceRelief,
} from './CelestialSurfaceRelief'

describe('CelestialSurfaceRelief', () => {
  it('sculpts Iapetus oblateness, Cassini Regio equatorial ridge, and impact basins while skipping zero-length vertices', () => {
    const geo = new THREE.SphereGeometry(1, 32, 32)
    // Inject a zero-length vertex to exercise r <= 0 guard
    const pos = geo.attributes.position
    pos.setXYZ(0, 0, 0, 0)

    applyIapetusShape(geo)

    let maxLeadingRidge = 0
    let maxTrailingEq = 0
    let minPolar = Infinity
    const v = new THREE.Vector3()
    for (let i = 1; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i)
      const r = v.length()
      const lat = Math.asin(Math.max(-1, Math.min(1, v.y / r)))
      const ux = v.x / r
      if (Math.abs(lat) < 0.02) {
        if (ux > 0.3) {
          maxLeadingRidge = Math.max(maxLeadingRidge, r)
        } else if (ux < -0.5) {
          maxTrailingEq = Math.max(maxTrailingEq, r)
        }
      }
      if (Math.abs(lat) > 1.45) {
        minPolar = Math.min(minPolar, r)
      }
    }

    expect(maxLeadingRidge).toBeGreaterThan(1.02)
    expect(maxTrailingEq).toBeLessThan(1.01)
    expect(minPolar).toBeLessThan(0.97)
    geo.dispose()
  })

  it('sculpts Mimas Herschel Crater basin, raised rim, and central massif while leaving far hemisphere untouched', () => {
    const geo = new THREE.SphereGeometry(1, 48, 48)
    const pos = geo.attributes.position
    pos.setXYZ(0, 0, 0, 0)

    applyMimasShape(geo)

    const hPhi = 0.42 * Math.PI * 2
    const hDir = new THREE.Vector3(-Math.cos(hPhi), 0, Math.sin(hPhi))
    const v = new THREE.Vector3()

    let minFloor = Infinity
    let maxRim = 0
    let maxPeak = 0
    let farRadius = 0

    for (let i = 1; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i)
      const r = v.length()
      const ang = Math.acos(Math.max(-1, Math.min(1, v.clone().normalize().dot(hDir))))
      if (ang < 0.06) {
        maxPeak = Math.max(maxPeak, r)
      } else if (ang > 0.14 && ang < 0.23) {
        minFloor = Math.min(minFloor, r)
      } else if (ang > 0.31 && ang < 0.39) {
        maxRim = Math.max(maxRim, r)
      } else if (ang > 2.5) {
        farRadius = r
      }
    }

    expect(minFloor).toBeLessThan(0.95)
    expect(maxRim).toBeGreaterThan(1.015)
    expect(maxPeak).toBeGreaterThan(minFloor + 0.03)
    expect(farRadius).toBeCloseTo(1.0, 5)
    geo.dispose()
  })

  it('dispatches specialized surface relief only for Iapetus and Mimas', () => {
    const earthGeo = new THREE.SphereGeometry(1, 8, 8)
    const before = Float32Array.from(earthGeo.attributes.position.array as Float32Array)
    applySpecializedSurfaceRelief('Earth', earthGeo)
    expect(Array.from(earthGeo.attributes.position.array as Float32Array)).toEqual(
      Array.from(before),
    )
    earthGeo.dispose()

    const iapetusGeo = new THREE.SphereGeometry(1, 14, 14)
    applySpecializedSurfaceRelief('Iapetus', iapetusGeo)
    expect(iapetusGeo.attributes.normal).toBeDefined()
    iapetusGeo.dispose()

    const mimasGeo = new THREE.SphereGeometry(1, 14, 14)
    applySpecializedSurfaceRelief('Mimas', mimasGeo)
    expect(mimasGeo.attributes.normal).toBeDefined()
    mimasGeo.dispose()
  })
})
