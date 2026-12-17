import * as THREE from 'three'

import {
  addSpacecraftStrut,
  createSpacecraftMaterial,
  type SpacecraftModelContext,
} from './SpacecraftGeometryHelpers'

interface IssPalette {
  hullWhite: THREE.MeshStandardMaterial
  hullSilver: THREE.MeshStandardMaterial
  trussSteel: THREE.MeshStandardMaterial
  radiatorMat: THREE.MeshStandardMaterial
  darkFrame: THREE.MeshStandardMaterial
  solarCopper: THREE.MeshStandardMaterial
  solarAmber: THREE.MeshStandardMaterial
  russianSolar: THREE.MeshStandardMaterial
}

function buildIntegratedTruss(mesh: THREE.Group, palette: IssPalette): void {
  const trussLen = 0.88
  const tH = 0.017
  const railOffsets: readonly [number, number][] = [
    [tH, tH],
    [tH, -tH],
    [-tH, tH],
    [-tH, -tH],
  ]
  for (const [ry, rz] of railOffsets) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(trussLen, 0.0038, 0.0038), palette.trussSteel)
    rail.position.set(0, ry, rz)
    mesh.add(rail)
  }

  // Truss cross-frames and diagonal bracing bays
  const bays = 16
  for (let i = 0; i <= bays; i++) {
    const x = -trussLen * 0.5 + (i / bays) * trussLen
    const postTop = new THREE.Mesh(
      new THREE.BoxGeometry(0.0032, 0.0032, tH * 2),
      palette.trussSteel,
    )
    postTop.position.set(x, tH, 0)
    mesh.add(postTop)
    const postBot = new THREE.Mesh(
      new THREE.BoxGeometry(0.0032, 0.0032, tH * 2),
      palette.trussSteel,
    )
    postBot.position.set(x, -tH, 0)
    mesh.add(postBot)
    const postF = new THREE.Mesh(new THREE.BoxGeometry(0.0032, tH * 2, 0.0032), palette.trussSteel)
    postF.position.set(x, 0, tH)
    mesh.add(postF)
    const postB = new THREE.Mesh(new THREE.BoxGeometry(0.0032, tH * 2, 0.0032), palette.trussSteel)
    postB.position.set(x, 0, -tH)
    mesh.add(postB)

    if (i < bays) {
      const xNext = -trussLen * 0.5 + ((i + 1) / bays) * trussLen
      const sgn = i % 2 === 0 ? 1 : -1
      addSpacecraftStrut(
        mesh,
        new THREE.Vector3(x, tH, sgn * tH),
        new THREE.Vector3(xNext, tH, -sgn * tH),
        0.0014,
        palette.trussSteel,
        4,
      )
      addSpacecraftStrut(
        mesh,
        new THREE.Vector3(x, sgn * tH, tH),
        new THREE.Vector3(xNext, -sgn * tH, tH),
        0.0014,
        palette.trussSteel,
        4,
      )
    }
  }

  // Central S0/S1/P1 truss structural boxes & SARJ rotary alpha-joints
  const s0Box = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.036, 0.038), palette.hullSilver)
  s0Box.position.set(0, 0.002, 0)
  mesh.add(s0Box)
  for (const side of [-1, 1]) {
    const sarj = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 0.018, 12),
      palette.hullWhite,
    )
    sarj.rotation.z = Math.PI / 2
    sarj.position.set(side * 0.255, 0, 0)
    mesh.add(sarj)
    const betaBlock = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.03, 0.032), palette.hullWhite)
    betaBlock.position.set(side * 0.34, 0, 0)
    mesh.add(betaBlock)
  }
}

function buildSolarArrayWing(wx: number, dirZ: number, palette: IssPalette): THREE.Group {
  const wingGroup = new THREE.Group()
  wingGroup.position.set(wx, 0, dirZ * 0.028)
  // Subtle sun-tracking beta-gimbal tilt matching real ISS photography
  wingGroup.rotation.z = 0.08 * (wx < 0 ? 1 : -1)

  const wingLen = 0.285
  // Central deployment mast truss running between the twin solar blankets
  const mast = new THREE.Mesh(new THREE.BoxGeometry(0.0055, 0.006, wingLen), palette.trussSteel)
  mast.position.set(0, 0, dirZ * wingLen * 0.5)
  wingGroup.add(mast)

  // Root & tip tensioning spreader bars
  for (const barZ of [0.012, wingLen]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.0045, 0.0045), palette.hullSilver)
    bar.position.set(0, 0, dirZ * barZ)
    wingGroup.add(bar)
  }

  // Twin golden-copper photovoltaic blankets flanking the central mast with segmented cross-ribs
  for (const bSide of [-1, 1]) {
    const blanket = new THREE.Mesh(
      new THREE.BoxGeometry(0.034, 0.0022, wingLen - 0.016),
      bSide > 0 ? palette.solarCopper : palette.solarAmber,
    )
    blanket.position.set(bSide * 0.022, 0, dirZ * (0.01 + (wingLen - 0.016) * 0.5))
    wingGroup.add(blanket)

    // Dark tension fold ribs across each solar blanket
    for (let r = 1; r <= 7; r++) {
      const rz = dirZ * (0.016 + (r / 8) * (wingLen - 0.024))
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.003, 0.0018), palette.darkFrame)
      rib.position.set(bSide * 0.022, 0, rz)
      wingGroup.add(rib)
    }
  }
  return wingGroup
}

function buildHabitationModules(mesh: THREE.Group, palette: IssPalette): void {
  const addModuleZ = (
    r: number,
    len: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
  ): THREE.Mesh => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 18), mat)
    m.rotation.x = Math.PI / 2
    m.position.set(x, y, z)
    mesh.add(m)
    return m
  }
  const addModuleX = (
    r: number,
    len: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
  ): THREE.Mesh => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 18), mat)
    m.rotation.z = Math.PI / 2
    m.position.set(x, y, z)
    mesh.add(m)
    return m
  }

  // US Orbital Segment spine (forward -Z): Harmony (Node 2), Destiny Lab, Unity (Node 1)
  addModuleZ(0.024, 0.068, 0, -0.024, -0.105, palette.hullWhite) // Harmony (Node 2)
  addModuleZ(0.025, 0.088, 0, -0.024, -0.028, palette.hullSilver) // Destiny Lab
  addModuleZ(0.024, 0.056, 0, -0.024, 0.044, palette.hullWhite) // Unity (Node 1)
  // Pressurized Mating Adapter (PMA-2) forward docking cone
  const pma = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.018, 0.022, 14), palette.darkFrame)
  pma.rotation.x = Math.PI / 2
  pma.position.set(0, -0.024, -0.15)
  mesh.add(pma)

  // ESA Columbus Lab (starboard +X off Harmony)
  addModuleX(0.023, 0.068, 0.056, -0.024, -0.102, palette.hullWhite)
  // JAXA Kibo Pressurized Lab (port -X off Harmony) + top ELM-PS storage drum + Exposed Facility porch
  addModuleX(0.025, 0.095, -0.068, -0.024, -0.102, palette.hullSilver)
  const kiboDrum = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.022, 0.044, 16),
    palette.hullWhite,
  )
  kiboDrum.position.set(-0.064, 0.016, -0.102)
  mesh.add(kiboDrum)
  const kiboPorch = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.01, 0.036), palette.trussSteel)
  kiboPorch.position.set(-0.136, -0.026, -0.102)
  mesh.add(kiboPorch)

  // Quest Airlock & Tranquility (Node 3) + Cupola observation dome off Unity
  addModuleX(0.018, 0.048, 0.044, -0.024, 0.044, palette.hullSilver)
  addModuleX(0.022, 0.062, -0.05, -0.024, 0.044, palette.hullWhite)
  const cupola = new THREE.Mesh(
    new THREE.CylinderGeometry(0.01, 0.015, 0.012, 8),
    palette.darkFrame,
  )
  cupola.position.set(-0.062, -0.048, 0.044)
  mesh.add(cupola)

  // Russian Orbital Segment (aft +Z): Zarya FGB, Zvezda Service Module & docked Soyuz
  addModuleZ(0.022, 0.092, 0, -0.02, 0.12, palette.hullSilver) // Zarya
  addModuleZ(0.023, 0.098, 0, -0.018, 0.214, palette.hullWhite) // Zvezda
  // Zvezda twin blue-grey Russian solar arrays
  for (const rSide of [-1, 1]) {
    const rWing = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.0022, 0.028), palette.russianSolar)
    rWing.position.set(rSide * 0.082, -0.018, 0.216)
    mesh.add(rWing)
  }
  // Docked Soyuz spacecraft at aft Zvezda port
  addModuleZ(0.013, 0.042, 0, -0.018, 0.284, palette.darkFrame)
  const soyuzOrb = new THREE.Mesh(new THREE.SphereGeometry(0.013, 12, 10), palette.hullWhite)
  soyuzOrb.position.set(0, -0.018, 0.268)
  mesh.add(soyuzOrb)
  for (const sSide of [-1, 1]) {
    const sPanel = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.0018, 0.014), palette.russianSolar)
    sPanel.position.set(sSide * 0.032, -0.018, 0.292)
    mesh.add(sPanel)
  }
}

export function buildIssModel(
  ctx: SpacecraftModelContext,
  material: THREE.MeshStandardMaterial,
  panelMat: THREE.MeshStandardMaterial,
): void {
  // Authentic International Space Station (ISS):
  // Integrated Truss Structure along X (-0.48..+0.48), 8 iconic golden-copper Kapton photovoltaic
  // solar wings (4 port + 4 starboard), 6 white TCS radiator panels, US Orbital Segment labs
  // (Destiny, Harmony, Unity, Columbus, Kibo + Exposed Facility), Russian Segment (Zarya, Zvezda
  // + Russian solar wings + docked Soyuz), and Canadarm2.
  const palette: IssPalette = {
    hullWhite: createSpacecraftMaterial(ctx, 0xe6ebf0, 'matte', 0.62, 0.14),
    hullSilver: createSpacecraftMaterial(ctx, 0xc4cdd8, 'metal', 0.34, 0.56),
    trussSteel: createSpacecraftMaterial(ctx, 0x9aa5b2, 'metal', 0.38, 0.56),
    radiatorMat: createSpacecraftMaterial(ctx, 0xf4f7fa, 'matte', 0.72, 0.08),
    darkFrame: createSpacecraftMaterial(ctx, 0x28303b, 'dark', 0.45, 0.4),
    solarCopper: createSpacecraftMaterial(ctx, 0xc47b2c, 'foil', 0.24, 0.65),
    solarAmber: createSpacecraftMaterial(ctx, 0xa8611e, 'foil', 0.26, 0.62),
    russianSolar: createSpacecraftMaterial(ctx, 0x2a4570, 'metal', 0.32, 0.52),
  }
  material.userData.pbrBucket = 'metal'
  panelMat.userData.pbrBucket = 'metal'

  // 1. Integrated Truss Structure (ITS) open space-frame spine along X (-0.45 to +0.45)
  buildIntegratedTruss(ctx.mesh, palette)

  // 2. Eight Iconic Golden-Copper Kapton Solar Array Wings (P6, P4, S4, S6 - twin blankets each)
  const wingXPositions = [-0.425, -0.32, 0.32, 0.425]
  for (const wx of wingXPositions) {
    // Mast canister hub at truss attachment
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.052, 10),
      palette.hullSilver,
    )
    hub.rotation.x = Math.PI / 2
    hub.position.set(wx, 0, 0)
    ctx.mesh.add(hub)

    for (const dirZ of [-1, 1]) {
      ctx.mesh.add(buildSolarArrayWing(wx, dirZ, palette))
    }
  }

  // 3. Six White Thermal Control System (TCS) Station Radiators + Outboard PV Radiators
  for (const side of [-1, 1]) {
    // Triple-panel main station radiator fan aft of S1/P1 truss
    for (let p = 0; p < 3; p++) {
      const radX = side * (0.115 + p * 0.026)
      const rad = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.0025, 0.145), palette.radiatorMat)
      rad.position.set(radX, 0.018, 0.095)
      rad.rotation.x = 0.12
      ctx.mesh.add(rad)
    }
    // Outboard P4/S4 photovoltaic radiator
    const pvRad = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.0025, 0.095), palette.radiatorMat)
    pvRad.position.set(side * 0.372, -0.014, -0.068)
    ctx.mesh.add(pvRad)
  }

  // 4. Pressurized Habitation & Laboratory Module Cluster (along Z axis)
  buildHabitationModules(ctx.mesh, palette)

  // Canadarm2 articulated robotic manipulator on the central truss
  addSpacecraftStrut(
    ctx.mesh,
    new THREE.Vector3(-0.02, 0.022, -0.01),
    new THREE.Vector3(-0.08, 0.062, -0.05),
    0.0032,
    palette.radiatorMat,
    6,
  )
  addSpacecraftStrut(
    ctx.mesh,
    new THREE.Vector3(-0.08, 0.062, -0.05),
    new THREE.Vector3(-0.12, 0.032, -0.09),
    0.0032,
    palette.radiatorMat,
    6,
  )

  ctx.mesh.scale.set(0.5, 0.5, 0.5)
}
