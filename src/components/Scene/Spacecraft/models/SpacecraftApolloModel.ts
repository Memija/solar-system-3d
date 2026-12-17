import * as THREE from 'three'

import { buildLunarModuleAscent, buildLunarModuleDescent } from './SpacecraftApolloLunarModule'
import {
  addSpacecraftStrut,
  createSpacecraftMaterial,
  type SpacecraftModelContext,
} from './SpacecraftGeometryHelpers'

export interface ApolloPalette {
  cmAluminum: THREE.MeshStandardMaterial
  smHullMat: THREE.MeshStandardMaterial
  smTrimMat: THREE.MeshStandardMaterial
  radiatorWhite: THREE.MeshStandardMaterial
  darkAlloy: THREE.MeshStandardMaterial
  nozzleMetal: THREE.MeshStandardMaterial
  nozzleInner: THREE.MeshStandardMaterial
  heatShieldMat: THREE.MeshStandardMaterial
  windowGlass: THREE.MeshStandardMaterial
  lmCabinMat: THREE.MeshStandardMaterial
  lmDarkBlanket: THREE.MeshStandardMaterial
  kaptonGold: THREE.MeshStandardMaterial
  kaptonAmber: THREE.MeshStandardMaterial
  kaptonBright: THREE.MeshStandardMaterial
}

export function addAlongX(
  mesh: THREE.Group,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x: number,
  y = 0,
  z = 0,
): THREE.Mesh {
  const part = new THREE.Mesh(geo, mat)
  part.rotation.z = -Math.PI / 2
  part.position.set(x, y, z)
  mesh.add(part)
  return part
}

function buildSpsEngine(mesh: THREE.Group, palette: ApolloPalette): void {
  const bellPoints: THREE.Vector2[] = []
  for (let i = 0; i <= 10; i++) {
    const t = i / 10 // 0 = throat (at -0.23), 1 = exit lip (at -0.37)
    const r = 0.028 + 0.048 * Math.pow(t, 0.62)
    const y = -t * 0.14
    bellPoints.push(new THREE.Vector2(r, y))
  }
  const spsBellGeo = new THREE.LatheGeometry(bellPoints, 28)
  const spsBell = new THREE.Mesh(spsBellGeo, palette.nozzleMetal)
  spsBell.rotation.z = -Math.PI / 2 // lathe -Y maps to -X (flaring wide toward -X!)
  spsBell.position.set(-0.23, 0, 0)
  mesh.add(spsBell)

  // Dark recessed interior cavity of the SPS engine bell
  const spsCoreGeo = new THREE.CylinderGeometry(0.026, 0.07, 0.132, 24, 1, true)
  addAlongX(mesh, spsCoreGeo, palette.nozzleInner, -0.298)
  // External cooling/stiffening rings around the SPS bell
  const ringSpecs: readonly [number, number][] = [
    [-0.265, 0.052],
    [-0.305, 0.065],
    [-0.345, 0.074],
    [-0.368, 0.077],
  ]
  for (const [rx, rr] of ringSpecs) {
    const ringGeo = new THREE.TorusGeometry(rr, 0.0028, 8, 28)
    const ring = new THREE.Mesh(ringGeo, palette.darkAlloy)
    ring.rotation.y = Math.PI / 2
    ring.position.set(rx, 0, 0)
    mesh.add(ring)
  }
}

function buildServiceModule(mesh: THREE.Group, palette: ApolloPalette): void {
  // Main brushed-aluminum SM cylinder (x = -0.23 to -0.015)
  addAlongX(mesh, new THREE.CylinderGeometry(0.112, 0.112, 0.215, 32), palette.smHullMat, -0.1225)
  // Aft heat bulkhead & forward structural collar flanges
  addAlongX(mesh, new THREE.CylinderGeometry(0.116, 0.116, 0.014, 32), palette.smTrimMat, -0.228)
  addAlongX(mesh, new THREE.CylinderGeometry(0.116, 0.116, 0.012, 32), palette.smTrimMat, -0.02)
  // Center structural ring divider
  addAlongX(mesh, new THREE.CylinderGeometry(0.1145, 0.1145, 0.008, 32), palette.smTrimMat, -0.122)

  // 4 curved white ECS thermal radiator panels wrapping the fore & aft SM bays
  for (let i = 0; i < 4; i++) {
    const thetaStart = i * (Math.PI / 2) + 0.22
    const thetaLen = Math.PI / 2 - 0.44
    const foreRadGeo = new THREE.CylinderGeometry(
      0.114,
      0.114,
      0.076,
      12,
      1,
      true,
      thetaStart,
      thetaLen,
    )
    addAlongX(mesh, foreRadGeo, palette.radiatorWhite, -0.072)
    const aftRadGeo = new THREE.CylinderGeometry(
      0.114,
      0.114,
      0.076,
      12,
      1,
      true,
      thetaStart,
      thetaLen,
    )
    addAlongX(mesh, aftRadGeo, palette.radiatorWhite, -0.174)
  }

  // 6 longitudinal structural bay ribs + prominent dorsal/port CM-SM umbilical fairing
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.205, 0.006, 0.006), palette.smTrimMat)
    rib.position.set(-0.122, Math.cos(ang) * 0.112, Math.sin(ang) * 0.112)
    rib.rotation.x = ang
    mesh.add(rib)
  }
  const umbilical = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.022, 0.016), palette.darkAlloy)
  umbilical.position.set(-0.075, 0.112, 0.012)
  mesh.add(umbilical)

  // Iconic 4 Cruciform RCS Thruster Quads mounted 90 deg apart around the upper Service Module
  const rcsGeo = new THREE.CylinderGeometry(0.0024, 0.0058, 0.015, 10)
  const nozzleSpecs: readonly [number, number, number, number, number, number][] = [
    [0.022, 0.01, 0, 0, 0, -Math.PI / 2],
    [-0.022, 0.01, 0, 0, 0, Math.PI / 2],
    [0, 0.01, 0.016, Math.PI / 2, 0, 0],
    [0, 0.01, -0.016, -Math.PI / 2, 0, 0],
  ]
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + Math.PI / 4
    const podGroup = new THREE.Group()
    podGroup.position.set(-0.068, Math.cos(ang) * 0.114, Math.sin(ang) * 0.114)
    podGroup.rotation.x = ang

    // Sloped trapezoidal thruster housing
    const podBody = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.022, 0.022), palette.darkAlloy)
    podBody.position.set(0, 0.008, 0)
    podGroup.add(podBody)

    // 4 miniature flared RCS nozzles (+X, -X, +Z, -Z)
    for (const [nx, ny, nz, rx, ry, rz] of nozzleSpecs) {
      const nMesh = new THREE.Mesh(rcsGeo, palette.nozzleMetal)
      nMesh.position.set(nx, ny, nz)
      nMesh.rotation.set(rx, ry, rz)
      podGroup.add(nMesh)
    }
    mesh.add(podGroup)
  }

  // Iconic 4-Dish S-Band High-Gain Antenna (HGA) Cluster on Aft Boom
  const hgaAnchor = new THREE.Vector3(-0.228, -0.088, 0.062)
  const hgaElbow = new THREE.Vector3(-0.268, -0.126, 0.092)
  const hgaHub = new THREE.Vector3(-0.282, -0.142, 0.104)
  addSpacecraftStrut(mesh, hgaAnchor, hgaElbow, 0.0042, palette.smTrimMat, 8)
  addSpacecraftStrut(mesh, hgaElbow, hgaHub, 0.0036, palette.smTrimMat, 8)

  const hgaGroup = new THREE.Group()
  hgaGroup.position.copy(hgaHub)
  hgaGroup.rotation.set(0.35, -0.45, 0.42)
  const hgaDishGeo = new THREE.SphereGeometry(0.024, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.38)
  const dishOffsets: readonly [number, number][] = [
    [-0.022, -0.022],
    [0.022, -0.022],
    [-0.022, 0.022],
    [0.022, 0.022],
  ]
  for (const [dy, dz] of dishOffsets) {
    const dish = new THREE.Mesh(hgaDishGeo, palette.radiatorWhite)
    dish.rotation.z = Math.PI / 2
    dish.position.set(0.01, dy, dz)
    hgaGroup.add(dish)
  }
  // Central S-band feed mast & reflector box
  const hgaMast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.003, 0.004, 0.042, 8),
    palette.smTrimMat,
  )
  hgaMast.rotation.z = Math.PI / 2
  hgaMast.position.set(-0.012, 0, 0)
  hgaGroup.add(hgaMast)
  mesh.add(hgaGroup)
}

function buildCommandModule(mesh: THREE.Group, palette: ApolloPalette): void {
  // Dark ablative Avcoat heat-shield shoulder ring where CM meets SM
  addAlongX(
    mesh,
    new THREE.CylinderGeometry(0.114, 0.117, 0.016, 32),
    palette.heatShieldMat,
    -0.006,
  )
  // Truncated conical Command Module pressure hull (blunt top at x = +0.128, NOT a sharp pencil point!)
  addAlongX(mesh, new THREE.CylinderGeometry(0.038, 0.114, 0.126, 32), palette.cmAluminum, 0.065)
  // Subtle mid-hull structural ring & docking collar ring
  addAlongX(mesh, new THREE.CylinderGeometry(0.078, 0.081, 0.005, 32), palette.smTrimMat, 0.064)
  addAlongX(mesh, new THREE.CylinderGeometry(0.036, 0.041, 0.014, 24), palette.darkAlloy, 0.135)

  // Recessed dark crew hatch & cockpit observation / rendezvous windows on the CM cone
  const hatchFrame = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.008, 0.04), palette.smTrimMat)
  hatchFrame.position.set(0.044, 0.085, 0)
  hatchFrame.rotation.z = -0.54
  mesh.add(hatchFrame)
  const hatchWindow = new THREE.Mesh(
    new THREE.BoxGeometry(0.015, 0.009, 0.015),
    palette.windowGlass,
  )
  hatchWindow.position.set(0.047, 0.086, 0)
  hatchWindow.rotation.z = -0.54
  mesh.add(hatchWindow)

  for (const sideSign of [-1, 1]) {
    // Side observation windows
    const sideWin = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.01, 0.018), palette.windowGlass)
    sideWin.position.set(0.048, 0.062, sideSign * 0.056)
    sideWin.rotation.set(sideSign * 0.65, 0, -0.5)
    mesh.add(sideWin)
    // Forward rendezvous windows near upper shoulder
    const rndzWin = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.009, 0.014), palette.windowGlass)
    rndzWin.position.set(0.088, 0.052, sideSign * 0.028)
    rndzWin.rotation.set(sideSign * 0.35, 0, -0.52)
    mesh.add(rndzWin)
  }

  // Docking Tunnel & Probe Ring joining CM Columbia to LM Eagle (x = +0.142 to +0.180)
  addAlongX(mesh, new THREE.CylinderGeometry(0.03, 0.03, 0.038, 20), palette.smTrimMat, 0.161)
  addAlongX(mesh, new THREE.CylinderGeometry(0.035, 0.035, 0.008, 20), palette.darkAlloy, 0.178)
}

export function buildApolloModel(
  ctx: SpacecraftModelContext,
  silverFoil: THREE.MeshStandardMaterial,
  _greyMat: THREE.MeshStandardMaterial,
  goldFoil: THREE.MeshStandardMaterial,
): void {
  // Authentic Apollo 11 Command & Service Module (Columbia) docked nose-to-nose with Lunar Module (Eagle),
  // oriented along the horizontal +X axis (SPS engine at -X -> SM -> CM -> Docking Tunnel -> LM Ascent -> LM Descent at +X).
  const palette: ApolloPalette = {
    cmAluminum: createSpacecraftMaterial(ctx, 0xd4dce6, 'metal', 0.28, 0.6),
    smHullMat: createSpacecraftMaterial(ctx, 0xb8c2ce, 'metal', 0.34, 0.56),
    smTrimMat: createSpacecraftMaterial(ctx, 0x6e7885, 'metal', 0.4, 0.52),
    radiatorWhite: createSpacecraftMaterial(ctx, 0xeef2f6, 'matte', 0.72, 0.08),
    darkAlloy: createSpacecraftMaterial(ctx, 0x3a414c, 'dark', 0.4, 0.48),
    nozzleMetal: createSpacecraftMaterial(ctx, 0x2c3038, 'dark', 0.42, 0.5),
    nozzleInner: createSpacecraftMaterial(ctx, 0x13151a, 'dark', 0.6, 0.2),
    heatShieldMat: createSpacecraftMaterial(ctx, 0x3b332c, 'dark', 0.55, 0.2),
    windowGlass: createSpacecraftMaterial(ctx, 0x121923, 'dark', 0.16, 0.65),
    lmCabinMat: createSpacecraftMaterial(ctx, 0xcbd2da, 'matte', 0.62, 0.18),
    lmDarkBlanket: createSpacecraftMaterial(ctx, 0x2f333a, 'dark', 0.54, 0.28),
    kaptonGold: createSpacecraftMaterial(ctx, 0xdfa628, 'foil', 0.24, 0.68),
    kaptonAmber: createSpacecraftMaterial(ctx, 0xc47e1c, 'foil', 0.26, 0.66),
    kaptonBright: createSpacecraftMaterial(ctx, 0xf2c54a, 'foil', 0.22, 0.7),
  }
  goldFoil.userData.pbrBucket = 'foil'
  silverFoil.userData.pbrBucket = 'metal'

  buildSpsEngine(ctx.mesh, palette)
  buildServiceModule(ctx.mesh, palette)
  buildCommandModule(ctx.mesh, palette)
  buildLunarModuleAscent(ctx.mesh, palette)
  buildLunarModuleDescent(ctx.mesh, palette)

  // Clean horizontal framing scale (no rotation.z needed; nose faces +X, dorsal faces +Y)
  ctx.mesh.scale.set(1.5, 1.5, 1.5)
}
