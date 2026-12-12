import * as THREE from 'three'

import { MajorStarsData } from '../../data/major-stars-data'
import type { StarfieldHandle } from '../../types'
import { equatorialToEcliptic3D } from '../astronomy/math-utils'
import { TextureGenerator } from '../textures/texture-generator'

export type { StarfieldHandle }

const SPECTRAL_COLORS: ReadonlyArray<[number, number, number]> = [
  [0.65, 0.8, 1.0],
  [0.86, 0.91, 1.0],
  [1.0, 1.0, 0.96],
  [1.0, 0.93, 0.72],
  [1.0, 0.76, 0.46],
  [1.0, 0.5, 0.38],
]

function buildSkyboxMesh(
  scene: THREE.Scene,
  isMobile: boolean,
): {
  skybox: THREE.Mesh
  skyGeometry: THREE.SphereGeometry
  skyTexture: THREE.Texture
  skyMaterial: THREE.MeshBasicMaterial
} {
  const skyGeometry = new THREE.SphereGeometry(50000, isMobile ? 20 : 28, isMobile ? 14 : 20)
  const textureUrl = `${import.meta.env.BASE_URL}textures/milky_way.webp`
  const skyTexture =
    typeof TextureGenerator.loadStaticImageTexture === 'function'
      ? TextureGenerator.loadStaticImageTexture(textureUrl, {
          colorSpace: THREE.SRGBColorSpace,
          minFilter: THREE.LinearFilter,
          generateMipmaps: false,
        })
      : (() => {
          const tex = new THREE.TextureLoader().load(textureUrl)
          tex.colorSpace = THREE.SRGBColorSpace
          tex.minFilter = THREE.LinearFilter
          tex.generateMipmaps = false
          return tex
        })()

  const skyMaterial = new THREE.MeshBasicMaterial({
    map: skyTexture,
    side: THREE.BackSide,
    transparent: false,
    depthWrite: false,
  })

  const skybox = new THREE.Mesh(skyGeometry, skyMaterial)
  skybox.rotation.x = Math.PI / 3
  skybox.renderOrder = -10
  skybox.matrixAutoUpdate = false
  skybox.updateMatrix()
  scene.add(skybox)
  skybox.updateMatrixWorld(true)
  skybox.matrixWorldAutoUpdate = false

  return { skybox, skyGeometry, skyTexture, skyMaterial }
}

function buildBackgroundStarPoints(
  scene: THREE.Scene,
  isMobile: boolean,
): {
  starPoints: THREE.Points
  starGeometry: THREE.BufferGeometry
  starMaterial: THREE.ShaderMaterial
} {
  const starCount = isMobile ? 1800 : 3200
  const starGeometry = new THREE.BufferGeometry()
  const starPositions = new Float32Array(starCount * 3)
  const starColors = new Float32Array(starCount * 3)
  const starSizes = new Float32Array(starCount)
  const starPhases = new Float32Array(starCount)

  for (let i = 0; i < starCount; i++) {
    const r = 45000 + THREE.MathUtils.seededRandom() * 4000
    const theta = THREE.MathUtils.seededRandom() * Math.PI * 2
    const phi = Math.acos(THREE.MathUtils.seededRandom() * 2 - 1)

    starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta)
    starPositions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta)
    starPositions[i * 3 + 2] = r * Math.cos(phi)

    const color =
      SPECTRAL_COLORS[Math.floor(THREE.MathUtils.seededRandom() * SPECTRAL_COLORS.length)]
    const brightness = 0.62 + THREE.MathUtils.seededRandom() * 0.38
    starColors[i * 3] = color[0] * brightness
    starColors[i * 3 + 1] = color[1] * brightness
    starColors[i * 3 + 2] = color[2] * brightness

    starSizes[i] = 18.0 + Math.pow(THREE.MathUtils.seededRandom(), 2.2) * 34.0
    starPhases[i] = THREE.MathUtils.seededRandom() * Math.PI * 2
  }

  starGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3))
  starGeometry.setAttribute('color', new THREE.BufferAttribute(starColors, 3))
  starGeometry.setAttribute('aSize', new THREE.BufferAttribute(starSizes, 1))
  starGeometry.setAttribute('aPhase', new THREE.BufferAttribute(starPhases, 1))

  const starMaterial = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec3 color;
      attribute float aSize;
      attribute float aPhase;
      uniform float time;
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
          vColor = color;
          vTwinkle = 0.82 + 0.18 * sin(time * 1.4 + aPhase);
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(aSize * (3000.0 / max(1.0, -mvPosition.z)), 1.4, 5.5);
          gl_Position = projectionMatrix * mvPosition;
          #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: `
      #include <logdepthbuf_pars_fragment>
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
          vec2 coord = gl_PointCoord - vec2(0.5);
          float d = length(coord) * 2.0;
          if (d > 1.0) discard;
          #include <logdepthbuf_fragment>
          float core = exp(-d * d * 4.2);
          gl_FragColor = vec4(vColor, core * 0.92 * vTwinkle);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
  })

  const starPoints = new THREE.Points(starGeometry, starMaterial)
  starPoints.renderOrder = -9
  starPoints.matrixAutoUpdate = false
  starPoints.updateMatrix()
  scene.add(starPoints)
  starPoints.updateMatrixWorld(true)
  starPoints.matrixWorldAutoUpdate = false

  return { starPoints, starGeometry, starMaterial }
}

function buildMajorCatalogStars(scene: THREE.Scene): {
  starMeshes: THREE.Object3D[]
  mergedMajorStars: THREE.Mesh
  batchedMajorGeo: THREE.BufferGeometry
  sharedMajorGeo: THREE.SphereGeometry
  sharedMajorMat: THREE.MeshBasicMaterial
} {
  const majorStarRadius = 48000
  const sharedMajorGeo = new THREE.SphereGeometry(140, 6, 4)
  const sharedMajorMat = new THREE.MeshBasicMaterial({ vertexColors: true })

  const basePosAttr = sharedMajorGeo.getAttribute('position') as THREE.BufferAttribute
  const baseIndex = sharedMajorGeo.getIndex()
  const vertsPerStar = basePosAttr.count
  const indicesPerStar = baseIndex ? baseIndex.count : vertsPerStar
  const majorStarCount = MajorStarsData.length

  const totalVerts = majorStarCount * vertsPerStar
  const mergedPositions = new Float32Array(totalVerts * 3)
  const mergedColors = new Float32Array(totalVerts * 3)
  const mergedIndices =
    totalVerts > 65535
      ? new Uint32Array(majorStarCount * indicesPerStar)
      : new Uint16Array(majorStarCount * indicesPerStar)

  const starMeshes: THREE.Object3D[] = []
  const tempColor = new THREE.Color()

  MajorStarsData.forEach((star, idx) => {
    const ecl = equatorialToEcliptic3D(star.ra, star.dec, majorStarRadius)
    const starMesh = new THREE.Mesh(sharedMajorGeo, sharedMajorMat)
    starMesh.position.set(ecl.x, ecl.y, ecl.z)
    starMesh.userData = star
    starMesh.matrixAutoUpdate = false
    starMesh.updateMatrix()
    starMesh.updateMatrixWorld(true)
    starMeshes.push(starMesh)

    tempColor.setHex(star.color ?? 0xffffff)
    const vOffset = idx * vertsPerStar
    for (let v = 0; v < vertsPerStar; v++) {
      const dst = (vOffset + v) * 3
      mergedPositions[dst] = basePosAttr.getX(v) + ecl.x
      mergedPositions[dst + 1] = basePosAttr.getY(v) + ecl.y
      mergedPositions[dst + 2] = basePosAttr.getZ(v) + ecl.z
      mergedColors[dst] = tempColor.r
      mergedColors[dst + 1] = tempColor.g
      mergedColors[dst + 2] = tempColor.b
    }

    const iOffset = idx * indicesPerStar
    if (baseIndex) {
      for (let k = 0; k < indicesPerStar; k++) {
        mergedIndices[iOffset + k] = baseIndex.getX(k) + vOffset
      }
    } else {
      for (let k = 0; k < indicesPerStar; k++) {
        mergedIndices[iOffset + k] = vOffset + k
      }
    }
  })

  const batchedMajorGeo = new THREE.BufferGeometry()
  batchedMajorGeo.setAttribute('position', new THREE.BufferAttribute(mergedPositions, 3))
  batchedMajorGeo.setAttribute('color', new THREE.BufferAttribute(mergedColors, 3))
  batchedMajorGeo.setIndex(new THREE.BufferAttribute(mergedIndices, 1))

  const mergedMajorStars = new THREE.Mesh(batchedMajorGeo, sharedMajorMat)
  mergedMajorStars.frustumCulled = false
  mergedMajorStars.matrixAutoUpdate = false
  mergedMajorStars.updateMatrix()
  scene.add(mergedMajorStars)
  mergedMajorStars.updateMatrixWorld(true)
  mergedMajorStars.matrixWorldAutoUpdate = false

  return { starMeshes, mergedMajorStars, batchedMajorGeo, sharedMajorGeo, sharedMajorMat }
}

export function buildStarfield(
  scene: THREE.Scene,
  _renderer?: THREE.WebGLRenderer,
  isMobile: boolean = false,
): StarfieldHandle {
  const { skybox, skyGeometry, skyTexture, skyMaterial } = buildSkyboxMesh(scene, isMobile)
  const { starPoints, starGeometry, starMaterial } = buildBackgroundStarPoints(scene, isMobile)
  const { starMeshes, mergedMajorStars, batchedMajorGeo, sharedMajorGeo, sharedMajorMat } =
    buildMajorCatalogStars(scene)

  return {
    skybox,
    starPoints,
    starMeshes,
    update: (elapsedDelta: number) => {
      if (elapsedDelta > 0) {
        starMaterial.uniforms.time.value += elapsedDelta
      }
    },
    dispose: () => {
      scene.remove(skybox)
      skyGeometry.dispose()
      const skyImg = skyTexture.image as { close?: () => void } | undefined
      if (skyImg && typeof skyImg.close === 'function') {
        skyImg.close()
      }
      skyTexture.dispose()
      skyMaterial.dispose()

      scene.remove(starPoints)
      starGeometry.dispose()
      starMaterial.dispose()

      scene.remove(mergedMajorStars)
      batchedMajorGeo.dispose()
      sharedMajorGeo.dispose()
      sharedMajorMat.dispose()
      starMeshes.length = 0
    },
  }
}
