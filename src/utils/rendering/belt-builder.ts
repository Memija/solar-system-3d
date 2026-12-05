import * as THREE from 'three'

export { buildStarfield, type StarfieldHandle } from './starfield-builder'

interface BeltOptions {
  count: number
  minDistance: number
  maxDistance: number
  ySpread: number
  radius: number
  emissive: number
  boundingRadius: number
  scaleBase: number
  scaleRange: number
  palettes: readonly number[]
}

function buildInstancedBelt(
  scene: THREE.Scene,
  visible: boolean,
  opts: BeltOptions,
): THREE.InstancedMesh {
  const geometry = new THREE.TetrahedronGeometry(opts.radius, 0)
  const material = new THREE.MeshLambertMaterial({ emissive: opts.emissive })

  const mesh = new THREE.InstancedMesh(geometry, material, opts.count)
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), opts.boundingRadius)

  const dummy = new THREE.Object3D()
  const color = new THREE.Color()

  for (let i = 0; i < opts.count; i++) {
    const angle = THREE.MathUtils.seededRandom() * Math.PI * 2
    const distance =
      opts.minDistance + THREE.MathUtils.seededRandom() * (opts.maxDistance - opts.minDistance)
    const yOffset = (THREE.MathUtils.seededRandom() - 0.5) * opts.ySpread

    dummy.position.set(Math.cos(angle) * distance, yOffset, Math.sin(angle) * distance)
    dummy.rotation.set(
      THREE.MathUtils.seededRandom() * Math.PI,
      THREE.MathUtils.seededRandom() * Math.PI,
      THREE.MathUtils.seededRandom() * Math.PI,
    )
    dummy.scale.setScalar(opts.scaleBase + THREE.MathUtils.seededRandom() * opts.scaleRange)
    dummy.updateMatrix()
    mesh.setMatrixAt(i, dummy.matrix)

    const hex = opts.palettes[Math.floor(THREE.MathUtils.seededRandom() * opts.palettes.length)]
    color.setHex(hex)
    mesh.setColorAt(i, color)
  }

  if (mesh.instanceColor) {
    mesh.instanceColor.needsUpdate = true
  }

  mesh.visible = visible
  mesh.matrixAutoUpdate = false
  mesh.updateMatrix()
  scene.add(mesh)
  mesh.updateMatrixWorld(true)
  mesh.matrixWorldAutoUpdate = false
  return mesh
}

export function buildAsteroidBelt(
  scene: THREE.Scene,
  visible: boolean,
  isMobile: boolean = false,
): THREE.InstancedMesh {
  return buildInstancedBelt(scene, visible, {
    count: isMobile ? 800 : 2000,
    minDistance: 200,
    maxDistance: 250,
    ySpread: 10,
    radius: 0.55,
    emissive: 0x0d1018,
    boundingRadius: 260,
    scaleBase: 0.5,
    scaleRange: 1.0,
    palettes: [0x3d352e, 0x4a4238, 0x7d7265, 0x918370, 0xaba49a, 0x5e564d],
  })
}

export function buildKuiperBelt(
  scene: THREE.Scene,
  visible: boolean,
  isMobile: boolean = false,
): THREE.InstancedMesh {
  return buildInstancedBelt(scene, visible, {
    count: isMobile ? 1000 : 2500,
    minDistance: 670,
    maxDistance: 850,
    ySpread: 30,
    radius: 0.88,
    emissive: 0x0e131d,
    boundingRadius: 860,
    scaleBase: 0.3,
    scaleRange: 1.5,
    palettes: [0xc4d4e0, 0xdee8f0, 0x825442, 0x54585c, 0x9faab3],
  })
}

export function buildHabitableZone(scene: THREE.Scene, visible: boolean): THREE.Mesh {
  const innerRadius = 120
  const outerRadius = 180

  const geometry = new THREE.RingGeometry(innerRadius, outerRadius, 128)
  const material = new THREE.ShaderMaterial({
    uniforms: {
      innerRadius: { value: innerRadius },
      outerRadius: { value: outerRadius },
      color: { value: new THREE.Color(0x10b981) },
      time: { value: 0 },
    },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec2 vUv;
      varying vec3 vPosition;
      void main() {
          vUv = uv;
          vPosition = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: `
      #include <logdepthbuf_pars_fragment>
      uniform float innerRadius;
      uniform float outerRadius;
      uniform vec3 color;
      varying vec2 vUv;
      varying vec3 vPosition;

      void main() {
          #include <logdepthbuf_fragment>
          float dist = length(vPosition.xy);
          float alpha = smoothstep(innerRadius, innerRadius + 10.0, dist) *
                        (1.0 - smoothstep(outerRadius - 10.0, outerRadius, dist));
          gl_FragColor = vec4(color, alpha * 0.15);
      }
    `,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })

  const mesh = new THREE.Mesh(geometry, material)
  mesh.rotation.x = -Math.PI / 2
  mesh.matrixAutoUpdate = false
  mesh.updateMatrix()
  mesh.visible = visible
  scene.add(mesh)
  mesh.updateMatrixWorld(true)
  mesh.matrixWorldAutoUpdate = false
  return mesh
}

export function buildEclipticGrid(scene: THREE.Scene, visible: boolean): THREE.PolarGridHelper {
  const grid = new THREE.PolarGridHelper(
    1000,
    16,
    10,
    64,
    new THREE.Color(0x1e4976),
    new THREE.Color(0x0f2744),
  )
  grid.matrixAutoUpdate = false
  grid.updateMatrix()
  grid.visible = visible

  if (grid.material instanceof THREE.Material) {
    grid.material.transparent = true
    grid.material.opacity = 0.3
    grid.material.depthWrite = false
  } else if (Array.isArray(grid.material)) {
    for (const mat of grid.material) {
      mat.transparent = true
      mat.opacity = 0.3
      mat.depthWrite = false
    }
  }

  scene.add(grid)
  grid.updateMatrixWorld(true)
  grid.matrixWorldAutoUpdate = false
  return grid
}
