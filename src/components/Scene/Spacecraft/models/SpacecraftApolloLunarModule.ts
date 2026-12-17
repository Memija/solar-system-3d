import * as THREE from 'three'

import type { ApolloPalette } from './SpacecraftApolloModel'
import { addAlongX } from './SpacecraftApolloModel'
import { addSpacecraftStrut, createCrinkledFoilCylinder } from './SpacecraftGeometryHelpers'

export function buildLunarModuleAscent(mesh: THREE.Group, palette: ApolloPalette): void {
  // Main angular faceted crew cabin (x = +0.182 to +0.285)
  const lmCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.072, 0.098, 8),
    palette.lmCabinMat,
  )
  lmCore.rotation.z = -Math.PI / 2
  lmCore.rotation.x = Math.PI / 8
  lmCore.position.set(0.232, 0.008, 0)
  mesh.add(lmCore)

  // Forward crew face housing (cantilevered brow with recessed hatch & twin triangular cockpit windows)
  const lmFrontFace = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.054, 0.096), palette.lmCabinMat)
  lmFrontFace.position.set(0.234, 0.052, 0)
  mesh.add(lmFrontFace)

  // Dark thermal shroud panels along ascent mid-section & aft equipment bay
  const lmAftBay = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.052, 0.086), palette.lmDarkBlanket)
  lmAftBay.position.set(0.236, -0.054, 0)
  mesh.add(lmAftBay)

  // Iconic twin angled triangular cockpit windows on LM Eagle's forward face (+Y)
  for (const sideSign of [-1, 1]) {
    const lmWin = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.01, 0.026), palette.windowGlass)
    lmWin.position.set(0.222, 0.079, sideSign * 0.025)
    lmWin.rotation.set(sideSign * 0.22, sideSign * 0.18, 0.14)
    mesh.add(lmWin)
  }
  // Forward square EVA egress hatch below the windows
  const lmHatch = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.008, 0.028), palette.darkAlloy)
  lmHatch.position.set(0.258, 0.08, 0)
  mesh.add(lmHatch)

  // Left & right bulging cylindrical/spherical propellant tank blisters wrapped in dark & gold foil
  for (const sideSign of [-1, 1]) {
    const tank = new THREE.Mesh(
      new THREE.SphereGeometry(0.044, 14, 12),
      sideSign > 0 ? palette.lmDarkBlanket : palette.kaptonAmber,
    )
    tank.scale.set(0.95, 0.9, 0.72)
    tank.position.set(0.236, -0.004, sideSign * 0.068)
    mesh.add(tank)

    // Structural side panels framing the blisters
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.048, 0.016), palette.lmCabinMat)
    cheek.position.set(0.232, 0.032, sideSign * 0.054)
    mesh.add(cheek)
  }

  // LM S-Band Steerable Dish & Rendezvous Radar Dish on top/fore cabin
  const lmDishGeo = new THREE.SphereGeometry(0.022, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.42)
  const sBandDish = new THREE.Mesh(lmDishGeo, palette.radiatorWhite)
  sBandDish.position.set(0.186, 0.068, 0.046)
  sBandDish.rotation.set(0.4, 0, 0.9)
  mesh.add(sBandDish)
  addSpacecraftStrut(
    mesh,
    new THREE.Vector3(0.2, 0.052, 0.034),
    new THREE.Vector3(0.186, 0.068, 0.046),
    0.003,
    palette.smTrimMat,
    8,
  )

  const radarDish = new THREE.Mesh(
    new THREE.SphereGeometry(0.017, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.42),
    palette.smTrimMat,
  )
  radarDish.position.set(0.182, 0.068, -0.032)
  radarDish.rotation.set(-0.3, 0, 1.1)
  mesh.add(radarDish)
  addSpacecraftStrut(
    mesh,
    new THREE.Vector3(0.198, 0.052, -0.024),
    new THREE.Vector3(0.182, 0.068, -0.032),
    0.003,
    palette.smTrimMat,
    8,
  )

  // 4 LM Ascent Corner RCS Thruster Quads on short outrigger booms
  const cornerSigns: readonly [number, number][] = [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ]
  const tinyNoz = new THREE.CylinderGeometry(0.0018, 0.0042, 0.011, 8)
  for (const [sy, sz] of cornerSigns) {
    const qPos = new THREE.Vector3(0.238, sy * 0.078, sz * 0.078)
    addSpacecraftStrut(
      mesh,
      new THREE.Vector3(0.238, sy * 0.046, sz * 0.046),
      qPos,
      0.0035,
      palette.darkAlloy,
      8,
    )
    const qBox = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.014, 0.014), palette.darkAlloy)
    qBox.position.copy(qPos)
    mesh.add(qBox)

    const nFore = new THREE.Mesh(tinyNoz, palette.nozzleMetal)
    nFore.rotation.z = -Math.PI / 2
    nFore.position.set(qPos.x + 0.011, qPos.y, qPos.z)
    mesh.add(nFore)
    const nAft = new THREE.Mesh(tinyNoz, palette.nozzleMetal)
    nAft.rotation.z = Math.PI / 2
    nAft.position.set(qPos.x - 0.011, qPos.y, qPos.z)
    mesh.add(nAft)
  }
}

export function buildLunarModuleDescent(mesh: THREE.Group, palette: ApolloPalette): void {
  // Octagonal descent stage hull wrapped in shimmering crinkled multi-tone gold Kapton foil
  const descentBaseGeo = createCrinkledFoilCylinder({
    topR: 0.106,
    bottomR: 0.11,
    height: 0.088,
    radialSegs: 8,
    heightSegs: 4,
    paletteHex: [0xebb638, 0xd18e1f, 0xf6cf5b, 0xb86d16],
    crinkleAmp: 0.022,
    minRadius: 0.05,
    freqX: 65,
    freqY: 80,
    freqZ: 55,
    jitterBase: 0.96,
    jitterRange: 0.08,
  })
  const descentStage = new THREE.Mesh(descentBaseGeo, palette.kaptonGold)
  descentStage.rotation.z = -Math.PI / 2
  descentStage.rotation.x = Math.PI / 8
  descentStage.position.set(0.328, 0, 0)
  mesh.add(descentStage)

  // Interstage structural collar & gold/black foil side panels on the 4 flat quadrants
  addAlongX(mesh, new THREE.CylinderGeometry(0.095, 0.104, 0.012, 8), palette.darkAlloy, 0.283)
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + Math.PI / 4
    const blanket = new THREE.Mesh(
      new THREE.BoxGeometry(0.072, 0.012, 0.056),
      i % 2 === 0 ? palette.kaptonBright : palette.kaptonAmber,
    )
    blanket.position.set(0.328, Math.cos(ang) * 0.104, Math.sin(ang) * 0.104)
    blanket.rotation.x = ang
    mesh.add(blanket)
  }

  // Flared open-ended Descent Engine Nozzle projecting cleanly from the bottom of the Descent Stage (+X)
  addAlongX(
    mesh,
    new THREE.CylinderGeometry(0.044, 0.02, 0.048, 22, 1, true),
    palette.nozzleMetal,
    0.392,
  )
  addAlongX(
    mesh,
    new THREE.CylinderGeometry(0.041, 0.018, 0.046, 20, 1, true),
    palette.nozzleInner,
    0.391,
  )
  addAlongX(mesh, new THREE.CylinderGeometry(0.019, 0.019, 0.004, 16), palette.nozzleInner, 0.371)
  const lmNozzleLip = new THREE.Mesh(
    new THREE.TorusGeometry(0.0435, 0.0022, 8, 22),
    palette.darkAlloy,
  )
  lmNozzleLip.rotation.y = Math.PI / 2
  lmNozzleLip.position.set(0.415, 0, 0)
  mesh.add(lmNozzleLip)

  // 4 Iconic Outstretched Spider Landing Legs with Diagonal Truss Struts & Gold Footpads
  const footPadGeo = new THREE.CylinderGeometry(0.024, 0.026, 0.007, 16)
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 // +Y (front with ladder), +Z, -Y, -Z
    const cy = Math.cos(ang)
    const cz = Math.sin(ang)
    const ty = -Math.sin(ang)
    const tz = Math.cos(ang)

    const topAnchor = new THREE.Vector3(0.296, cy * 0.102, cz * 0.102)
    const knee = new THREE.Vector3(0.352, cy * 0.168, cz * 0.168)
    const foot = new THREE.Vector3(0.418, cy * 0.194, cz * 0.194)
    const leftLowAnchor = new THREE.Vector3(0.362, cy * 0.098 + ty * 0.046, cz * 0.098 + tz * 0.046)
    const rightLowAnchor = new THREE.Vector3(
      0.362,
      cy * 0.098 - ty * 0.046,
      cz * 0.098 - tz * 0.046,
    )
    const leftMidAnchor = new THREE.Vector3(0.312, cy * 0.098 + ty * 0.048, cz * 0.098 + tz * 0.048)
    const rightMidAnchor = new THREE.Vector3(
      0.312,
      cy * 0.098 - ty * 0.048,
      cz * 0.098 - tz * 0.048,
    )

    // Primary gold-wrapped telescoping shock strut & lower leg
    addSpacecraftStrut(mesh, topAnchor, knee, 0.0052, palette.kaptonBright, 8)
    addSpacecraftStrut(mesh, knee, foot, 0.004, palette.smTrimMat, 8)
    // Upper & lower V-shaped diagonal truss struts
    addSpacecraftStrut(mesh, leftMidAnchor, knee, 0.003, palette.smTrimMat, 8)
    addSpacecraftStrut(mesh, rightMidAnchor, knee, 0.003, palette.smTrimMat, 8)
    addSpacecraftStrut(mesh, leftLowAnchor, knee, 0.0028, palette.darkAlloy, 8)
    addSpacecraftStrut(mesh, rightLowAnchor, knee, 0.0028, palette.darkAlloy, 8)

    // Circular warm gold-anodized landing dish footpad
    const pad = new THREE.Mesh(footPadGeo, palette.kaptonGold)
    pad.rotation.z = -Math.PI / 2
    pad.position.copy(foot)
    mesh.add(pad)

    // Thin lunar-contact feeler probe extending slightly beyond footpad
    addSpacecraftStrut(
      mesh,
      foot,
      new THREE.Vector3(0.436, cy * 0.2, cz * 0.2),
      0.0014,
      palette.darkAlloy,
      8,
    )

    // Egress porch & ladder rungs on the forward (+Y, i === 0) landing leg!
    if (i === 0) {
      const porch = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.032, 0.036), palette.smTrimMat)
      porch.position.set(0.286, 0.116, 0)
      mesh.add(porch)
      for (let rung = 0; rung < 5; rung++) {
        const rt = 0.25 + rung * 0.15
        const rx = 0.296 + (0.41 - 0.296) * rt
        const ry = 0.106 + (0.19 - 0.106) * rt
        const rungMesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.003, 0.003, 0.022),
          palette.radiatorWhite,
        )
        rungMesh.position.set(rx, ry + 0.005, 0)
        mesh.add(rungMesh)
      }
    }
  }
}
