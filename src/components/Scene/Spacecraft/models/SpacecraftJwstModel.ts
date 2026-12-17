import * as THREE from 'three'

import {
  addSpacecraftStrut,
  createSpacecraftMaterial,
  type SpacecraftModelContext,
} from './SpacecraftGeometryHelpers'

export function buildJwstModel(
  ctx: SpacecraftModelContext,
  material: THREE.MeshStandardMaterial,
  mirrorMat: THREE.MeshStandardMaterial,
): void {
  // Authentic James Webb Space Telescope (JWST):
  // 5-layer fanned kite/diamond Kapton sunshield (silvery-chrome cold side to rose-pink sun side),
  // 18 individual concave gold-coated beryllium hexagonal primary mirror segments, black carbon
  // 3-strut secondary mirror tripod, AOS central baffle, cryogenic ISIM backplane, and sun-facing
  // spacecraft bus with solar panel, Ka-band dish & aft momentum trim flap.
  const mirrorGold = createSpacecraftMaterial(ctx, 0xf4be2a, 'foil', 0.16, 0.72)
  const mirrorGoldWarm = createSpacecraftMaterial(ctx, 0xe8ad1e, 'foil', 0.18, 0.7)
  const carbonBlack = createSpacecraftMaterial(ctx, 0x1b2029, 'dark', 0.44, 0.36)
  const busGold = createSpacecraftMaterial(ctx, 0xdca024, 'foil', 0.25, 0.66)
  const strutSilver = createSpacecraftMaterial(ctx, 0xbcc6d2, 'metal', 0.34, 0.56)
  const solarDark = createSpacecraftMaterial(ctx, 0x1c2b48, 'dark', 0.26, 0.52)
  const whiteDish = createSpacecraftMaterial(ctx, 0xedf2f7, 'matte', 0.68, 0.1)
  material.userData.pbrBucket = 'metal'
  mirrorMat.userData.pbrBucket = 'foil'

  const { mesh } = ctx

  // 1. Five-Layer Diamond/Kite Kapton Sunshield (fanned wider at bow/stern/side tips)
  // Layer colors transition authentically from silvery top (cryogenic) to rosy silicon-Kapton bottom (sun-facing)
  const layerConfigs: Array<{
    yBase: number
    edgeDrop: number
    scale: number
    hex: number
    bucket: 'chrome' | 'foil'
  }> = [
    { yBase: -0.008, edgeDrop: 0.012, scale: 0.96, hex: 0xd9dfe8, bucket: 'chrome' },
    { yBase: -0.02, edgeDrop: 0.006, scale: 0.98, hex: 0xd2c9d8, bucket: 'foil' },
    { yBase: -0.032, edgeDrop: 0.0, scale: 1.0, hex: 0xccb5c7, bucket: 'foil' },
    { yBase: -0.044, edgeDrop: -0.007, scale: 1.02, hex: 0xc9a0b6, bucket: 'foil' },
    { yBase: -0.056, edgeDrop: -0.015, scale: 1.04, hex: 0xc88fa3, bucket: 'foil' },
  ]

  const bowX = 0.37
  const sternX = -0.3
  const wingZ = 0.22
  const midBowX = 0.14
  const midSternX = -0.14

  for (const cfg of layerConfigs) {
    const layerMat = createSpacecraftMaterial(ctx, cfg.hex, cfg.bucket, 0.2, 0.66)
    const s = cfg.scale
    const yC = cfg.yBase
    const yE = cfg.yBase + cfg.edgeDrop
    // 6-vertex kite/diamond perimeter + center hub for subtle tensioned dish & fanned edge separation
    const verts = new Float32Array([
      0,
      yC,
      0, // 0: center
      bowX * s,
      yE + 0.008,
      0, // 1: forward bow tip
      midBowX * s,
      yE,
      wingZ * s, // 2: bow-starboard shoulder
      midSternX * s,
      yE,
      wingZ * 0.88 * s, // 3: stern-starboard shoulder
      sternX * s,
      yE + 0.006,
      0, // 4: aft stern tip
      midSternX * s,
      yE,
      -wingZ * 0.88 * s, // 5: stern-port shoulder
      midBowX * s,
      yE,
      -wingZ * s, // 6: bow-port shoulder
    ])
    const indices = [0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 6, 0, 6, 1]
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(verts, 3))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    mesh.add(new THREE.Mesh(geo, layerMat))
  }

  // Sunshield corner spreader bars & telescoping membrane deployment booms
  const cornerTips: [number, number][] = [
    [bowX * 1.03, 0],
    [midBowX * 1.03, wingZ * 1.03],
    [midSternX * 1.03, wingZ * 0.9],
    [sternX * 1.03, 0],
    [midSternX * 1.03, -wingZ * 0.9],
    [midBowX * 1.03, -wingZ * 1.03],
  ]
  for (const [cx, cz] of cornerTips) {
    addSpacecraftStrut(
      mesh,
      new THREE.Vector3(cx, 0.012, cz),
      new THREE.Vector3(cx, -0.078, cz),
      0.0032,
      strutSilver,
      6,
    )
  }
  // Central telescoping sunshield deployment booms under the lower layer
  addSpacecraftStrut(
    mesh,
    new THREE.Vector3(sternX * 1.02, -0.068, 0),
    new THREE.Vector3(bowX * 1.02, -0.068, 0),
    0.0036,
    strutSilver,
    6,
  )
  addSpacecraftStrut(
    mesh,
    new THREE.Vector3(0, -0.068, -wingZ * 1.02),
    new THREE.Vector3(0, -0.068, wingZ * 1.02),
    0.0036,
    strutSilver,
    6,
  )

  // 2. Iconic 18-Segment Gold-Coated Beryllium Hexagonal Primary Mirror (facing +X over the kite bow!)
  const mirrorCenterY = 0.148
  const mirrorBaseX = -0.015
  const hexR = 0.0255
  const hexPitchY = hexR * Math.sqrt(3) * 1.065
  const hexPitchZ = hexR * 1.5 * 1.065
  const hexGeo = new THREE.CylinderGeometry(hexR, hexR, 0.009, 6)

  // Exact 2-ring honeycomb (6 inner + 12 outer = 18 hexagonal gold segments; center (0,0) open for AOS baffle)
  let segIdx = 0
  for (let q = -2; q <= 2; q++) {
    for (let r = -2; r <= 2; r++) {
      const s = -q - r
      const ring = Math.max(Math.abs(q), Math.abs(r), Math.abs(s))
      if (ring < 1 || ring > 2) {
        continue
      }

      const sy = mirrorCenterY + (r + q * 0.5) * hexPitchY
      const sz = q * hexPitchZ
      const dy = sy - mirrorCenterY
      const dz = sz
      // Subtle concave parabolic dish curvature so gold tiles glint dynamically at slightly different angles
      const dishOffsetX = (dy * dy + dz * dz) * 1.15

      const hexMesh = new THREE.Mesh(hexGeo, segIdx++ % 3 === 0 ? mirrorGoldWarm : mirrorGold)
      hexMesh.rotation.z = -Math.PI / 2
      hexMesh.position.set(mirrorBaseX + dishOffsetX, sy, sz)
      // Tilt each hexagonal facet gently toward the secondary mirror focus
      hexMesh.rotation.y = -dz * 1.4
      hexMesh.rotation.z += dy * 1.4
      mesh.add(hexMesh)
    }
  }

  // Dark carbon-composite Primary Mirror Backplane & Cryogenic ISIM Instrument Module behind mirror (-X)
  const backplane = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.112, 0.012, 6), carbonBlack)
  backplane.rotation.z = -Math.PI / 2
  backplane.position.set(mirrorBaseX - 0.014, mirrorCenterY, 0)
  mesh.add(backplane)

  const isimBox = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.145, 0.115), carbonBlack)
  isimBox.position.set(mirrorBaseX - 0.062, mirrorCenterY - 0.005, 0)
  mesh.add(isimBox)
  // Radiative cryogenic louvers on ISIM aft side
  const isimRad = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.105, 0.082), strutSilver)
  isimRad.position.set(mirrorBaseX - 0.108, mirrorCenterY, 0)
  mesh.add(isimRad)
  // Deployable Telescope Tower Assembly (DTA) connecting mirror to sunshield/bus
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.12, 12), carbonBlack)
  tower.position.set(mirrorBaseX - 0.028, 0.028, 0)
  mesh.add(tower)

  // Central Black Aft Optics Subsystem (AOS) Baffle Snout protruding through the center hex gap
  const aosSnout = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.021, 0.062, 14), carbonBlack)
  aosSnout.rotation.z = -Math.PI / 2
  aosSnout.position.set(mirrorBaseX + 0.03, mirrorCenterY, 0)
  mesh.add(aosSnout)

  // 3. Iconic Black Carbon-Composite 3-Strut Secondary Mirror Tripod
  const secPos = new THREE.Vector3(mirrorBaseX + 0.235, mirrorCenterY + 0.012, 0)
  addSpacecraftStrut(
    mesh,
    new THREE.Vector3(mirrorBaseX + 0.008, mirrorCenterY + 0.118, 0),
    secPos,
    0.0042,
    carbonBlack,
    6,
  )
  addSpacecraftStrut(
    mesh,
    new THREE.Vector3(mirrorBaseX + 0.015, mirrorCenterY - 0.095, 0.072),
    secPos,
    0.004,
    carbonBlack,
    6,
  )
  addSpacecraftStrut(
    mesh,
    new THREE.Vector3(mirrorBaseX + 0.015, mirrorCenterY - 0.095, -0.072),
    secPos,
    0.004,
    carbonBlack,
    6,
  )

  // Secondary Mirror Housing & Convex Gold Mirror facing back toward Primary Mirror
  const secHousing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.026, 0.018, 16),
    carbonBlack,
  )
  secHousing.rotation.z = -Math.PI / 2
  secHousing.position.copy(secPos).add(new THREE.Vector3(0.006, 0, 0))
  mesh.add(secHousing)
  const secMirror = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.004, 16), mirrorGold)
  secMirror.rotation.z = -Math.PI / 2
  secMirror.position.copy(secPos).add(new THREE.Vector3(-0.004, 0, 0))
  mesh.add(secMirror)

  // 4. Sun-Facing Spacecraft Bus, Solar Array, Ka-Band Dish & Aft Momentum Flap (underneath shield)
  const bus = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.056, 0.092), busGold)
  bus.position.set(-0.02, -0.096, 0)
  mesh.add(bus)
  const busPanel = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.044, 0.096), carbonBlack)
  busPanel.position.set(-0.015, -0.096, 0)
  mesh.add(busPanel)

  // Sun-facing deployable solar panel array & Ka-band high-gain dish beneath bus
  const solarWing = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.004, 0.042), solarDark)
  solarWing.position.set(-0.145, -0.102, 0.022)
  solarWing.rotation.z = 0.14
  mesh.add(solarWing)
  const kaDish = new THREE.Mesh(
    new THREE.SphereGeometry(0.024, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.36),
    whiteDish,
  )
  kaDish.position.set(0.055, -0.128, -0.024)
  kaDish.rotation.x = Math.PI
  mesh.add(kaDish)
  // Aft silver momentum trim flap stabilizing solar radiation pressure at L2
  const trimFlap = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.003, 0.078), strutSilver)
  trimFlap.position.set(-0.335, -0.072, 0)
  trimFlap.rotation.z = -0.35
  mesh.add(trimFlap)

  mesh.scale.set(1.5, 1.5, 1.5)
}
