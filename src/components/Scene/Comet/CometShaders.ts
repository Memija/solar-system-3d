import * as THREE from 'three'

export interface SharedCometTailAttributes {
  position: THREE.BufferAttribute
  lifetime: THREE.BufferAttribute
  tailKind: THREE.BufferAttribute
  count: number
}

export const DESKTOP_TAIL_PARTICLES = 4000
export const MOBILE_TAIL_PARTICLES = 1500

export const COMA_VERTEX_SHADER = `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  varying vec3 vNormal;
  varying vec3 vViewPosition;
  void main() {
    vNormal = normalize(normalMatrix * normal);
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vViewPosition = -mvPosition.xyz;
    gl_Position = projectionMatrix * mvPosition;
    #include <logdepthbuf_vertex>
  }
`

export const COMA_FRAGMENT_SHADER = `
  #include <logdepthbuf_pars_fragment>
  uniform vec3 color;
  varying vec3 vNormal;
  varying vec3 vViewPosition;
  void main() {
    #include <logdepthbuf_fragment>
    vec3 normal = normalize(vNormal);
    vec3 viewDir = normalize(vViewPosition);
    float intensity = pow(max(dot(normal, viewDir), 0.0), 1.5);
    gl_FragColor = vec4(color, intensity);
  }
`

export const TAIL_VERTEX_SHADER = `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  uniform vec3 sunDirection;
  uniform vec3 orbitLateral;
  uniform float nucleusRadius;
  uniform float time;
  attribute float lifetime;
  attribute float tailKind;
  varying float vAlpha;
  varying float vKind;
  void main() {
    vKind = tailKind;
    float speedScale = mix(1.25, 0.72, tailKind);
    float currentLife = fract(lifetime + time * speedScale);
    vAlpha = 1.0 - currentLife;
    vec3 offset = position * nucleusRadius;
    float offsetLen = length(offset);
    vec3 radialDir = offsetLen > 0.0001 ? (offset / offsetLen) : vec3(0.0, 1.0, 0.0);
    float tailLen = mix(92.0, 74.0, tailKind);
    float coneSpread = mix(6.5, 17.5, tailKind);
    vec3 curveDrift = orbitLateral * (tailKind * currentLife * currentLife * 22.0);
    vec3 tailMove = sunDirection * (currentLife * tailLen) + curveDrift;
    offset += radialDir * (currentLife * coneSpread);
    vec4 mvPosition = modelViewMatrix * vec4(tailMove + offset, 1.0);
    float size = mix(305.0, 405.0, tailKind) * vAlpha;
    gl_PointSize = max(1.5, size / max(0.1, -mvPosition.z));
    gl_Position = projectionMatrix * mvPosition;
    #include <logdepthbuf_vertex>
  }
`

export const TAIL_FRAGMENT_SHADER = `
  #include <logdepthbuf_pars_fragment>
  uniform vec3 color;
  uniform vec3 dustColor;
  uniform float tailVisibility;
  varying float vAlpha;
  varying float vKind;
  void main() {
    vec2 coord = gl_PointCoord - vec2(0.5);
    float r = length(coord);
    if (r > 0.5) discard;
    #include <logdepthbuf_fragment>
    float intensity = pow(1.0 - (r * 2.0), 1.35);
    vec3 particleColor = mix(color, dustColor, vKind);
    gl_FragColor = vec4(particleColor, vAlpha * intensity * 0.64 * tailVisibility);
  }
`

let sharedComaGeo: THREE.SphereGeometry | null = null
let sharedTailAttrsDesktop: SharedCometTailAttributes | null = null
let sharedTailAttrsMobile: SharedCometTailAttributes | null = null

/** Deterministic Mulberry32 PRNG so shared comet tail buffers never depend on global RNG state. */
function createSeededRng(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function getOrCreateSharedComaGeometry(): THREE.SphereGeometry {
  if (!sharedComaGeo) {
    sharedComaGeo = new THREE.SphereGeometry(1, 16, 12)
    sharedComaGeo.userData.shared = true
  }
  return sharedComaGeo
}

export function getOrCreateSharedTailAttributes(isMobile: boolean): SharedCometTailAttributes {
  const cached = isMobile ? sharedTailAttrsMobile : sharedTailAttrsDesktop
  if (cached) {
    return cached
  }

  const count = isMobile ? MOBILE_TAIL_PARTICLES : DESKTOP_TAIL_PARTICLES
  const rand = createSeededRng(isMobile ? 0x51a7c0de : 0x7a11c0de)
  const positions = new Float32Array(count * 3)
  const lifetimes = new Float32Array(count)
  const tailKinds = new Float32Array(count)

  for (let i = 0; i < count; i++) {
    const rx = rand() - 0.5
    const ry = rand() - 0.5
    const rz = rand() - 0.5
    positions[i * 3] = Math.abs(rx) < 1e-4 && Math.abs(ry) < 1e-4 && Math.abs(rz) < 1e-4 ? 1e-3 : rx
    positions[i * 3 + 1] = ry
    positions[i * 3 + 2] = rz
    lifetimes[i] = rand()
    tailKinds[i] = i % 12 < 5 ? 0.0 : 1.0
  }

  const attrs: SharedCometTailAttributes = {
    position: new THREE.BufferAttribute(positions, 3),
    lifetime: new THREE.BufferAttribute(lifetimes, 1),
    tailKind: new THREE.BufferAttribute(tailKinds, 1),
    count,
  }
  if (isMobile) {
    sharedTailAttrsMobile = attrs
  } else {
    sharedTailAttrsDesktop = attrs
  }
  return attrs
}

export function createComaMaterial(color: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(color) } },
    vertexShader: COMA_VERTEX_SHADER,
    fragmentShader: COMA_FRAGMENT_SHADER,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
  })
}

export function createTailMaterial(nucleusRadius: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      color: { value: new THREE.Color(0x7dd3fc) },
      dustColor: { value: new THREE.Color(0xfef3c7) },
      sunDirection: { value: new THREE.Vector3(1, 0, 0) },
      orbitLateral: { value: new THREE.Vector3(0, 0, 1) },
      nucleusRadius: { value: nucleusRadius },
      time: { value: 0 },
      tailVisibility: { value: 1 },
    },
    vertexShader: TAIL_VERTEX_SHADER,
    fragmentShader: TAIL_FRAGMENT_SHADER,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
}

export function disposeSharedCometResources(): void {
  sharedComaGeo?.dispose()
  sharedComaGeo = null
  sharedTailAttrsDesktop = null
  sharedTailAttrsMobile = null
}
