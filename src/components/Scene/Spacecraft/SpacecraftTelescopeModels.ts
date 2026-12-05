import * as THREE from 'three'

import {
  addSpacecraftStrut,
  createCrinkledFoilCylinder,
  createSpacecraftMaterial,
  type SpacecraftModelContext,
} from './SpacecraftMaterials'

export function buildHubbleModel(
  ctx: SpacecraftModelContext,
  material: THREE.MeshStandardMaterial,
  panelMat: THREE.MeshStandardMaterial,
): void {
  // Authentic Hubble Space Telescope (HST, post-SM4 configuration):
  // Step-diameter mirror-silver MLI foil forward optical tube + wider aft equipment shroud,
  // angled open rounded aperture door revealing dark recessed telescope baffle, twin rigid
  // aluminum-framed SA-3 dark photovoltaic solar wings, and dual TDRS high-gain dish booms.
  const polishedFoil = createSpacecraftMaterial(ctx, 0xdde4ec, 'chrome', 0.16, 0.68)
  const aftAluminum = createSpacecraftMaterial(ctx, 0xc8d2dc, 'metal', 0.28, 0.6)
  const trimAlloy = createSpacecraftMaterial(ctx, 0x8c97a4, 'metal', 0.36, 0.55)
  const doorWhite = createSpacecraftMaterial(ctx, 0xeef2f6, 'matte', 0.64, 0.12)
  const darkBaffle = createSpacecraftMaterial(ctx, 0x13171e, 'dark', 0.55, 0.25)
  const solarDarkBlue = createSpacecraftMaterial(ctx, 0x1b2942, 'dark', 0.24, 0.56)
  const goldTape = createSpacecraftMaterial(ctx, 0xdca228, 'foil', 0.26, 0.66)
  material.userData.pbrBucket = 'metal'
  panelMat.userData.pbrBucket = 'dark'

  const { mesh } = ctx

  // 1. Wider Aft Shroud & Equipment Section (y = -0.215 to -0.035, radius 0.095)
  const aftBody = new THREE.Mesh(new THREE.CylinderGeometry(0.094, 0.096, 0.18, 32), aftAluminum)
  aftBody.position.set(0, -0.125, 0)
  mesh.add(aftBody)

  // Aft instrument bay doors & circumferential reinforcement bands
  for (const ry of [-0.21, -0.13, -0.042]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.0965, 0.0032, 8, 32), trimAlloy)
    band.rotation.x = Math.PI / 2
    band.position.set(0, ry, 0)
    mesh.add(band)
  }
  // Tapered transition shoulder connecting wider Aft Shroud to narrower Forward Optical Tube
  const shoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.094, 0.026, 32), aftAluminum)
  shoulder.position.set(0, -0.022, 0)
  mesh.add(shoulder)

  // 4 raised radial instrument bay radiator/door panels around the Equipment Section
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + Math.PI / 4
    const bayDoor = new THREE.Mesh(
      new THREE.BoxGeometry(0.056, 0.092, 0.01),
      i % 2 === 0 ? polishedFoil : trimAlloy,
    )
    bayDoor.position.set(Math.cos(ang) * 0.093, -0.125, Math.sin(ang) * 0.093)
    bayDoor.rotation.y = -ang + Math.PI / 2
    mesh.add(bayDoor)
  }
  // Aft bulkhead mechanical end-cap & grapple docking ring
  const aftCap = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.082, 0.014, 24), trimAlloy)
  aftCap.position.set(0, -0.22, 0)
  mesh.add(aftCap)
  const aftRing = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.005, 8, 20), darkBaffle)
  aftRing.rotation.x = Math.PI / 2
  aftRing.position.set(0, -0.228, 0)
  mesh.add(aftRing)

  // 2. Crinkled Mirror-Silver MLI Foil Forward Light Shield / Optical Tube (y = -0.010 to +0.215)
  const fwdFoilGeo = createCrinkledFoilCylinder({
    topR: 0.074,
    bottomR: 0.075,
    height: 0.224,
    radialSegs: 28,
    heightSegs: 8,
    paletteHex: [0xe6edf4, 0xcad3de, 0xf2f6fa, 0xb8c3d0],
    crinkleAmp: 0.024,
  })
  const fwdTube = new THREE.Mesh(fwdFoilGeo, polishedFoil)
  fwdTube.position.set(0, 0.102, 0)
  mesh.add(fwdTube)

  // Structural banding rings + iconic gold EVA handrail/grapple accents on the optical tube
  for (const ry of [0.025, 0.098, 0.168, 0.21]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0765, 0.0028, 8, 28), trimAlloy)
    ring.rotation.x = Math.PI / 2
    ring.position.set(0, ry, 0)
    mesh.add(ring)
  }
  for (const side of [-1, 1]) {
    const goldPatch = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.006, 12), goldTape)
    goldPatch.rotation.z = Math.PI / 2
    goldPatch.position.set(side * 0.075, 0.178, 0.022)
    mesh.add(goldPatch)
  }

  // Open Forward Aperture Baffle Cavity & Iconic Angled Open Rounded Aperture Door
  const openCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.075, 0.075, 0.018, 28, 1, true),
    trimAlloy,
  )
  openCollar.position.set(0, 0.218, 0)
  mesh.add(openCollar)
  const darkAperture = new THREE.Mesh(
    new THREE.CylinderGeometry(0.071, 0.071, 0.006, 28),
    darkBaffle,
  )
  darkAperture.position.set(0, 0.216, 0)
  mesh.add(darkAperture)
  // Secondary mirror spider hub visible slightly inside the dark aperture
  const secHub = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.008, 14), trimAlloy)
  secHub.position.set(0, 0.218, 0)
  mesh.add(secHub)

  // Hinged open rounded aperture lid (tilted ~118 deg open off the -Z rim!)
  const doorGroup = new THREE.Group()
  doorGroup.position.set(0, 0.224, -0.075)
  doorGroup.rotation.x = -0.44 // Swept wide open upward & slightly back, just like HST-SM4 photo
  const doorRect = new THREE.Mesh(new THREE.BoxGeometry(0.132, 0.095, 0.006), doorWhite)
  doorRect.position.set(0, 0.048, 0)
  doorGroup.add(doorRect)
  const doorArc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.066, 0.066, 0.006, 20, 1, false, -Math.PI / 2, Math.PI),
    doorWhite,
  )
  doorArc.rotation.x = Math.PI / 2
  doorArc.position.set(0, 0.095, 0)
  doorGroup.add(doorArc)
  const hingeBar = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.01, 0.012), trimAlloy)
  hingeBar.position.set(0, 0.004, 0.002)
  doorGroup.add(hingeBar)
  mesh.add(doorGroup)

  // 3. Twin Rigid Aluminum-Framed SA-3 Solar Array Wings (+X and -X)
  for (const side of [-1, 1]) {
    const wingGroup = new THREE.Group()
    wingGroup.position.set(side * 0.082, -0.005, 0)
    wingGroup.rotation.x = 0.28 // Slight realistic orbital sun angle

    // Tubular rotation drive arm from body to solar panel spine
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.265, 10), trimAlloy)
    arm.rotation.z = Math.PI / 2
    arm.position.set(side * 0.132, 0, 0)
    wingGroup.add(arm)

    // Outer aluminum frame & twin crisp dark-blue photovoltaic cell panels per wing
    for (const subZ of [-0.034, 0.034]) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.222, 0.006, 0.056), aftAluminum)
      frame.position.set(side * 0.165, 0, subZ)
      wingGroup.add(frame)
      const cells = new THREE.Mesh(new THREE.BoxGeometry(0.212, 0.008, 0.048), solarDarkBlue)
      cells.position.set(side * 0.165, 0, subZ)
      wingGroup.add(cells)
      // Metallic cell-string divider ribs
      for (let r = -2; r <= 2; r++) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.0025, 0.009, 0.052), trimAlloy)
        rib.position.set(side * (0.165 + r * 0.042), 0, subZ)
        wingGroup.add(rib)
      }
    }
    mesh.add(wingGroup)
  }

  // 4. Twin High-Gain TDRS Communication Dish Antennas on Long Booms (+Z and -Z)
  const hgaDishGeo = new THREE.SphereGeometry(0.034, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.36)
  for (const sideZ of [-1, 1]) {
    const root = new THREE.Vector3(0, 0.012, sideZ * 0.075)
    const tip = new THREE.Vector3(0, 0.036, sideZ * 0.215)
    addSpacecraftStrut(mesh, root, tip, 0.0038, trimAlloy, 8)
    const dish = new THREE.Mesh(hgaDishGeo, darkBaffle)
    dish.position.copy(tip)
    dish.rotation.x = sideZ > 0 ? Math.PI * 0.35 : -Math.PI * 0.35
    mesh.add(dish)
    const feed = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.003, 0.016, 6), aftAluminum)
    feed.position.copy(tip).add(new THREE.Vector3(0, sideZ > 0 ? 0.008 : -0.008, sideZ * 0.006))
    mesh.add(feed)
  }

  mesh.scale.set(0.5, 0.5, 0.5)
}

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
