import * as THREE from 'three'

import type { CelestialBodyData, MoonData } from '../../../../types'
import {
  fragmentShader as sunFragmentShader,
  vertexShader as sunVertexShader,
} from '../../../../utils/rendering/sun-shader'
import { TextureGenerator } from '../../../../utils/textures/texture-generator'
import {
  applyBodyMeshScale,
  createLowBodyGeometry,
  createRingGeometry,
  getSharedAtmoLowGeo,
} from '../geometry/CelestialGeometry'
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

interface AtmosphereConfig {
  color: number
  scale: number
  coefficient: number
  power: number
}

const ATMOSPHERE_CONFIGS: Record<string, AtmosphereConfig> = {
  Earth: { color: 0x38bdf8, scale: 1.018, coefficient: 0.52, power: 3.9 },
  Venus: { color: 0xf59e0b, scale: 1.022, coefficient: 0.44, power: 3.6 },
  Mars: { color: 0xf97316, scale: 1.012, coefficient: 0.28, power: 4.8 },
  Jupiter: { color: 0xfde68a, scale: 1.012, coefficient: 0.28, power: 4.4 },
  Saturn: { color: 0xfef08a, scale: 1.012, coefficient: 0.28, power: 4.4 },
  Uranus: { color: 0x67e8f9, scale: 1.018, coefficient: 0.38, power: 3.9 },
  Neptune: { color: 0x3b82f6, scale: 1.02, coefficient: 0.44, power: 3.9 },
  Titan: { color: 0xd97706, scale: 1.025, coefficient: 0.34, power: 3.6 },
}

const GAS_OR_CLOUD_WORLDS = new Set(['Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Venus', 'Titan'])
const GAS_GIANTS = new Set(['Jupiter', 'Saturn', 'Uranus', 'Neptune'])

export interface BodyMaterialResult {
  material: THREE.Material
  shaderMaterial?: THREE.ShaderMaterial
}

function createEarthMaterial(): THREE.MeshStandardMaterial {
  // High-resolution NASA Blue Marble WebP satellite map + NASA Black Marble night-lights map +
  // pre-baked static ocean/ice/land roughness map (all decoded off-thread via createImageBitmap)
  const textureUrl = `${import.meta.env.BASE_URL}textures/earth_equirectangular.webp`
  const roughnessUrl = `${import.meta.env.BASE_URL}textures/earth_roughness.webp`
  const lightsUrl = `${import.meta.env.BASE_URL}textures/earth_lights.webp`

  let texture: THREE.Texture
  let roughnessMap: THREE.Texture
  let nightLightsMap: THREE.Texture

  if (typeof TextureGenerator.loadStaticImageTexture === 'function') {
    texture = TextureGenerator.loadStaticImageTexture(textureUrl, {
      colorSpace: THREE.SRGBColorSpace,
      anisotropy: TextureGenerator.maxAnisotropy,
      minFilter: THREE.LinearMipmapLinearFilter,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
    })
    roughnessMap = TextureGenerator.loadStaticImageTexture(roughnessUrl, {
      minFilter: THREE.LinearMipmapLinearFilter,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
    })
    nightLightsMap = TextureGenerator.loadStaticImageTexture(lightsUrl, {
      colorSpace: THREE.SRGBColorSpace,
      anisotropy: TextureGenerator.maxAnisotropy,
      minFilter: THREE.LinearMipmapLinearFilter,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
    })
  } else {
    roughnessMap = TextureGenerator.getPlanetRoughnessMap('Earth')
    texture = new THREE.TextureLoader().load(textureUrl, (loadedTex) => {
      if (loadedTex?.image) {
        TextureGenerator.updateEarthRoughnessFromImage(loadedTex.image)
      }
    })
    nightLightsMap = new THREE.TextureLoader().load(lightsUrl)
    nightLightsMap.colorSpace = THREE.SRGBColorSpace
    nightLightsMap.wrapS = THREE.RepeatWrapping
    nightLightsMap.wrapT = THREE.ClampToEdgeWrapping
  }

  const earthMaterial = new THREE.MeshStandardMaterial({
    map: texture,
    roughnessMap,
    roughness: 0.9,
    metalness: 0.05,
    color: 0xffffff,
  })
  applyEarthDayNightShader(earthMaterial, nightLightsMap)
  return earthMaterial
}

function createMoonMaterial(color: number): THREE.MeshStandardMaterial {
  // Defer Lunar Reconnaissance Orbiter equirectangular map (~414 KB) behind shared 8x4 placeholder
  // at boot (Moon.mesh is distance-culled in the wide overview) and decode off-thread on approach/focus
  const buildMoonMaterial = (texture: THREE.Texture, bumpMap: THREE.Texture | null) => {
    const moonMat = new THREE.MeshStandardMaterial({
      map: texture,
      bumpMap: bumpMap ?? texture,
      bumpScale: 0.028,
      roughness: 0.92,
      metalness: 0.02,
      color: 0xffffff,
    })
    applyMoonEarthshineShader(moonMat)
    return moonMat
  }

  if (
    typeof TextureGenerator.getOrDeferPlanetSurface === 'function' &&
    typeof createImageBitmap === 'function'
  ) {
    return TextureGenerator.getOrDeferPlanetSurface('Moon', color, buildMoonMaterial)
  }

  const textureUrl = `${import.meta.env.BASE_URL}textures/moon.webp`
  const texture =
    typeof TextureGenerator.loadStaticImageTexture === 'function'
      ? TextureGenerator.loadStaticImageTexture(textureUrl, {
          colorSpace: THREE.SRGBColorSpace,
          anisotropy: TextureGenerator.maxAnisotropy,
          minFilter: THREE.LinearMipmapLinearFilter,
          wrapS: THREE.RepeatWrapping,
          wrapT: THREE.ClampToEdgeWrapping,
        })
      : new THREE.TextureLoader().load(textureUrl)
  return buildMoonMaterial(texture, texture)
}

function createStandardBodyMaterial(
  data: CelestialBodyData | MoonData,
): THREE.MeshStandardMaterial {
  const isGasOrCloud = GAS_OR_CLOUD_WORLDS.has(data.name)
  const isCrateredIceMoon = data.name === 'Mimas' || data.name === 'Iapetus'
  const metalness = GAS_GIANTS.has(data.name) ? 0.0 : isCrateredIceMoon ? 0.02 : 0.05
  const roughness = isGasOrCloud
    ? 0.95
    : data.name === 'Iapetus'
      ? 0.93
      : data.name === 'Mimas'
        ? 0.92
        : 0.82
  const bumpScale = data.name === 'Mimas' ? 6.5 : data.name === 'Iapetus' ? 6.0 : 0.025

  const buildMaterial = (texture: THREE.Texture, bumpMap: THREE.Texture | null) => {
    const bodyMat = new THREE.MeshStandardMaterial({
      map: texture,
      ...(bumpMap ? { bumpMap, bumpScale } : {}),
      roughness,
      metalness,
      color: 0xffffff,
    })
    applyCelestialDarksideShader(bodyMat)
    return bodyMat
  }

  if (typeof TextureGenerator.getOrDeferPlanetSurface === 'function') {
    return TextureGenerator.getOrDeferPlanetSurface(data.name, data.color, buildMaterial)
  }

  return buildMaterial(
    TextureGenerator.getPlanetTexture(data.name),
    TextureGenerator.getPlanetBumpMap(data.name),
  )
}

export function createBodyMaterial(data: CelestialBodyData | MoonData): BodyMaterialResult {
  if (data.name === 'Sun') {
    const sunMaterial = new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 } },
      vertexShader: sunVertexShader,
      fragmentShader: sunFragmentShader,
      side: THREE.FrontSide,
      transparent: false,
      depthWrite: true,
      depthTest: true,
    })
    return { material: sunMaterial, shaderMaterial: sunMaterial }
  }

  if (data.name === 'Earth') {
    return { material: createEarthMaterial() }
  }

  if (data.name === 'Moon') {
    return { material: createMoonMaterial(data.color) }
  }

  return { material: createStandardBodyMaterial(data) }
}

export interface PrimaryBodyMeshResult {
  mesh: THREE.Mesh
  lowGeometry: THREE.SphereGeometry
  shaderMaterial?: THREE.ShaderMaterial
}

export function createPrimaryBodyMesh(
  data: CelestialBodyData | MoonData,
  isMoon: boolean,
): PrimaryBodyMeshResult {
  const lowGeometry = createLowBodyGeometry(data, isMoon)
  const { material, shaderMaterial } = createBodyMaterial(data)
  const mesh = new THREE.Mesh(lowGeometry, material)
  if (data.name !== 'Sun') {
    mesh.castShadow = true
    mesh.receiveShadow = true
  }
  applyBodyMeshScale(mesh, data.name)
  return { mesh, lowGeometry, shaderMaterial }
}

export function createSolarCoronaMesh(radius: number): THREE.Mesh {
  const coronaGeo = new THREE.SphereGeometry(radius * 1.28, 24, 24)
  const coronaMat = new THREE.ShaderMaterial({
    uniforms: {
      glowColor: { value: new THREE.Color(1.0, 0.58, 0.14) },
      innerColor: { value: new THREE.Color(1.0, 0.88, 0.45) },
    },
    vertexShader: CORONA_VERTEX_SHADER,
    fragmentShader: CORONA_FRAGMENT_SHADER,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  })
  const coronaMesh = new THREE.Mesh(coronaGeo, coronaMat)
  coronaMesh.matrixAutoUpdate = false
  coronaMesh.updateMatrix?.()
  return coronaMesh
}

export function createAtmosphereMesh(name: string, radius: number): THREE.Mesh | undefined {
  const config = ATMOSPHERE_CONFIGS[name]
  if (!config) {
    return undefined
  }

  const atmosphereMaterial = new THREE.ShaderMaterial({
    uniforms: {
      glowColor: { value: new THREE.Color(config.color) },
      coefficient: { value: config.coefficient },
      power: { value: config.power },
    },
    vertexShader: ATMOSPHERE_VERTEX_SHADER,
    fragmentShader: ATMOSPHERE_FRAGMENT_SHADER,
    side: THREE.FrontSide,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  })

  const atmosphereMesh = new THREE.Mesh(getSharedAtmoLowGeo(), atmosphereMaterial)
  atmosphereMesh.scale.setScalar(radius * config.scale)
  atmosphereMesh.matrixAutoUpdate = false
  atmosphereMesh.updateMatrix?.()
  return atmosphereMesh
}

export function createEarthCloudMesh(radius: number): THREE.Mesh {
  // Earth Cloud Sphere - seamless 2:1 equirectangular crisp white cloud deck (deferred until close/focus)
  const cloudGeometry = new THREE.SphereGeometry(radius * 1.008, 32, 32)
  const buildCloudMaterial = (cloudTexture: THREE.Texture) => {
    const cloudMat = new THREE.MeshStandardMaterial({
      map: cloudTexture,
      transparent: true,
      opacity: 0.88,
      roughness: 0.35,
      metalness: 0.0,
      color: 0xffffff,
      side: THREE.FrontSide,
      blending: THREE.NormalBlending,
      depthWrite: false,
    })
    applyEarthCloudsShader(cloudMat)
    return cloudMat
  }

  const cloudMaterial =
    typeof TextureGenerator.getOrDeferPlanetSurface === 'function'
      ? TextureGenerator.getOrDeferPlanetSurface('EarthClouds', 0xffffff, buildCloudMaterial)
      : buildCloudMaterial(TextureGenerator.getPlanetTexture('EarthClouds'))

  const cloudMesh = new THREE.Mesh(cloudGeometry, cloudMaterial)
  cloudMesh.receiveShadow = true
  return cloudMesh
}

export interface EarthAuroraRig {
  material: THREE.ShaderMaterial
  north: THREE.Mesh
  south: THREE.Mesh
}

export function createEarthAuroraRig(radius: number): EarthAuroraRig {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      colorBase: { value: new THREE.Color(0.12, 0.95, 0.42) },
      colorMid: { value: new THREE.Color(0.08, 0.78, 0.95) },
      colorTop: { value: new THREE.Color(0.68, 0.18, 0.95) },
      opacity: { value: 0.85 },
    },
    vertexShader: AURORA_VERTEX_SHADER,
    fragmentShader: AURORA_FRAGMENT_SHADER,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  })

  // Auroral ovals hover at geomagnetic polar caps (~70-75 deg latitude)
  const northGeo = new THREE.CylinderGeometry(
    radius * 0.33,
    radius * 0.28,
    radius * 0.12,
    48,
    4,
    true,
  )
  const north = new THREE.Mesh(northGeo, material)
  north.position.set(0, radius * 0.96, 0)
  north.matrixAutoUpdate = false
  north.updateMatrix?.()

  const southGeo = new THREE.CylinderGeometry(
    radius * 0.28,
    radius * 0.33,
    radius * 0.12,
    48,
    4,
    true,
  )
  const south = new THREE.Mesh(southGeo, material)
  south.position.set(0, -radius * 0.96, 0)
  south.matrixAutoUpdate = false
  south.updateMatrix?.()

  return { material, north, south }
}

export function createRingMesh(data: CelestialBodyData | MoonData): THREE.Mesh | null {
  if (!('rings' in data) || !data.rings || data.rings.length === 0) {
    return null
  }

  const finalGeo = createRingGeometry(data.rings)
  const ringTexture = TextureGenerator.getRingTexture(data.name)
  const material = new THREE.MeshStandardMaterial({
    map: ringTexture,
    emissiveMap: ringTexture,
    emissive: new THREE.Color(0x9ab2d4),
    emissiveIntensity: 0.11,
    side: THREE.DoubleSide,
    transparent: true,
    alphaTest: 0.04,
    roughness: 0.78,
    metalness: 0.0,
    depthWrite: false,
  })

  const ringMesh = new THREE.Mesh(finalGeo, material)
  // Planet casts spherical shadow onto rings; ring plane must not self-shadow in PointLight cubemap
  ringMesh.castShadow = false
  ringMesh.receiveShadow = true
  // Rings are aligned with the planet's equator in the XZ plane
  ringMesh.rotation.x = Math.PI / 2
  ringMesh.matrixAutoUpdate = false
  ringMesh.updateMatrix?.()
  return ringMesh
}
