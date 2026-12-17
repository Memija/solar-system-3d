import * as THREE from 'three'

import {
  addSpacecraftStrut,
  createCrinkledFoilCylinder,
  createSpacecraftMaterial,
  type SpacecraftModelContext,
} from './SpacecraftGeometryHelpers'

export function buildCassiniModel(
  ctx: SpacecraftModelContext,
  material: THREE.MeshStandardMaterial,
  foilMat: THREE.MeshStandardMaterial,
): void {
  // Authentic Cassini-Huygens Orbiter:
  // Large 4 m white parabolic HGA dish with 12 underside structural ribs & feed tripod (+Y),
  // multi-tiered crinkled gold Kapton main bus & Remote Sensing Pallet, iconic attached
  // Huygens Titan lander saucer aeroshell (-Z flank), 3 finned black RTGs, twin main engine
  // bells (-Y), 11 m gold-truss magnetometer boom (+X), and 3 slender RPWS whip antennas.
  const dishWhite = createSpacecraftMaterial(ctx, 0xf0f4f8, 'matte', 0.64, 0.12)
  const dishTrim = createSpacecraftMaterial(ctx, 0xb6c0cc, 'metal', 0.36, 0.54)
  const kaptonGold = createSpacecraftMaterial(ctx, 0xe2a826, 'foil', 0.24, 0.68)
  const kaptonAmber = createSpacecraftMaterial(ctx, 0xc4821a, 'foil', 0.26, 0.66)
  const darkAlloy = createSpacecraftMaterial(ctx, 0x282e38, 'dark', 0.42, 0.44)
  const rtgBlack = createSpacecraftMaterial(ctx, 0x1b1f26, 'dark', 0.46, 0.42)
  const boomGold = createSpacecraftMaterial(ctx, 0xd49c2a, 'foil', 0.28, 0.64)
  const whipChrome = createSpacecraftMaterial(ctx, 0xdce4ee, 'chrome', 0.18, 0.68)
  material.userData.pbrBucket = 'metal'
  foilMat.userData.pbrBucket = 'foil'

  const { mesh } = ctx

  // 1. Large 4 m White Parabolic High-Gain Antenna (HGA) Dish (+Y)
  const dishPts: THREE.Vector2[] = []
  const dishR = 0.165
  for (let i = 0; i <= 10; i++) {
    const t = i / 10
    const r = t * dishR
    const y = 0.044 * t * t // True concave upward parabola facing +Y
    dishPts.push(new THREE.Vector2(r, y))
  }
  const hgaDish = new THREE.Mesh(new THREE.LatheGeometry(dishPts, 32), dishWhite)
  hgaDish.position.set(0, 0.165, 0)
  mesh.add(hgaDish)

  // Outer rim ring & 12 radial structural stiffening ribs on the underside of the dish
  const dishRim = new THREE.Mesh(new THREE.TorusGeometry(dishR, 0.0038, 8, 32), dishTrim)
  dishRim.rotation.x = Math.PI / 2
  dishRim.position.set(0, 0.209, 0)
  mesh.add(dishRim)
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2
    addSpacecraftStrut(
      mesh,
      new THREE.Vector3(Math.cos(ang) * 0.032, 0.16, Math.sin(ang) * 0.032),
      new THREE.Vector3(Math.cos(ang) * (dishR - 0.004), 0.204, Math.sin(ang) * (dishR - 0.004)),
      0.0024,
      dishTrim,
      5,
    )
  }

  // HGA Tripod Feed Struts & Central Sub-Reflector / Low-Gain Antenna (LGA-1)
  const feedTop = new THREE.Vector3(0, 0.268, 0)
  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * Math.PI * 2
    addSpacecraftStrut(
      mesh,
      new THREE.Vector3(Math.cos(ang) * 0.118, 0.19, Math.sin(ang) * 0.118),
      feedTop,
      0.0028,
      dishTrim,
      6,
    )
  }
  const subRef = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.014, 0.026, 16), dishWhite)
  subRef.position.copy(feedTop)
  mesh.add(subRef)
  const lgaCap = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.009, 0.022, 12), darkAlloy)
  lgaCap.position.set(0, 0.29, 0)
  mesh.add(lgaCap)

  // 2. Multi-Tiered Crinkled Gold Kapton Bus, Propulsion Stack & Remote Sensing Pallet
  // Upper Equipment Module (connecting HGA to 12-sided electronics bus)
  const upperMod = new THREE.Mesh(
    createCrinkledFoilCylinder({
      topR: 0.068,
      bottomR: 0.088,
      height: 0.072,
      radialSegs: 12,
      heightSegs: 3,
      paletteHex: [0xebb638, 0xd4921e, 0xf3cb58, 0xbc7416],
      crinkleAmp: 0.024,
    }),
    kaptonGold,
  )
  upperMod.position.set(0, 0.118, 0)
  mesh.add(upperMod)

  // 12-Sided Electronics Bus with recessed dark thermal louver panels
  const busCore = new THREE.Mesh(new THREE.CylinderGeometry(0.094, 0.094, 0.082, 12), darkAlloy)
  busCore.position.set(0, 0.044, 0)
  mesh.add(busCore)
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2
    const bay = new THREE.Mesh(
      new THREE.BoxGeometry(0.036, 0.068, 0.008),
      i % 3 === 0 ? dishTrim : kaptonAmber,
    )
    bay.position.set(Math.cos(ang) * 0.094, 0.044, Math.sin(ang) * 0.094)
    bay.rotation.y = -ang + Math.PI / 2
    mesh.add(bay)
  }

  // Main Crinkled Gold Propulsion Module & Aft Thermal Blanket Skirt
  const propTank = new THREE.Mesh(
    createCrinkledFoilCylinder({
      topR: 0.088,
      bottomR: 0.096,
      height: 0.165,
      radialSegs: 16,
      heightSegs: 6,
      paletteHex: [0xebb638, 0xd08d1c, 0xf6cf5c, 0xb86e14],
      crinkleAmp: 0.028,
    }),
    kaptonGold,
  )
  propTank.position.set(0, -0.078, 0)
  mesh.add(propTank)

  // Remote Sensing Pallet (ISS wide/narrow cameras, VIMS, UVIS) on +Z flank
  const rspBox = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.072, 0.052), darkAlloy)
  rspBox.position.set(0.022, 0.022, 0.112)
  mesh.add(rspBox)
  const issCam = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.04, 12), dishTrim)
  issCam.rotation.x = Math.PI / 2
  issCam.position.set(0.008, 0.034, 0.146)
  mesh.add(issCam)
  const vimsCam = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.01, 0.032, 10), kaptonAmber)
  vimsCam.rotation.x = Math.PI / 2
  vimsCam.position.set(0.038, 0.014, 0.142)
  mesh.add(vimsCam)

  // 3. ICONIC ATTACHED HUYGENS TITAN LANDER PROBE (-Z flank saucer aeroshell!)
  const huygensGroup = new THREE.Group()
  huygensGroup.position.set(0, -0.045, -0.118)
  huygensGroup.rotation.x = -Math.PI / 2
  // Conical front heat shield (2.7 m saucer profile)
  const hShieldPts = [
    new THREE.Vector2(0.0, 0.042),
    new THREE.Vector2(0.026, 0.039),
    new THREE.Vector2(0.088, 0.01),
    new THREE.Vector2(0.092, 0.0),
    new THREE.Vector2(0.072, -0.024),
    new THREE.Vector2(0.0, -0.028),
  ]
  const huygensBody = new THREE.Mesh(new THREE.LatheGeometry(hShieldPts, 24), kaptonAmber)
  huygensGroup.add(huygensBody)
  // Dark charred carbon-phenolic thermal shield rim collar & rear back-cover
  const hRim = new THREE.Mesh(new THREE.TorusGeometry(0.091, 0.0045, 8, 24), darkAlloy)
  hRim.rotation.x = Math.PI / 2
  hRim.position.set(0, 0.004, 0)
  huygensGroup.add(hRim)
  const hNose = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.056, 0.016, 20), kaptonGold)
  hNose.position.set(0, 0.034, 0)
  huygensGroup.add(hNose)
  mesh.add(huygensGroup)
  // Huygens mounting tripod struts anchoring saucer cleanly to Cassini's bus
  const huygensMounts: readonly [number, number][] = [
    [-0.045, 0.02],
    [0.045, 0.02],
    [0, -0.05],
  ]
  for (const [sx, sy] of huygensMounts) {
    addSpacecraftStrut(
      mesh,
      new THREE.Vector3(sx * 0.8, -0.045 + sy, -0.082),
      new THREE.Vector3(sx, -0.045 + sy, -0.115),
      0.0032,
      dishTrim,
      6,
    )
  }

  // 4. Three Finned Black RTGs & Twin Flared Main Engine Bells (-Y)
  const rtgAngles = [-0.55, 0.15, 0.85]
  for (const rAng of rtgAngles) {
    const rtgGroup = new THREE.Group()
    rtgGroup.position.set(Math.cos(rAng) * 0.095, -0.135, Math.sin(rAng) * 0.095)
    rtgGroup.rotation.y = -rAng
    rtgGroup.rotation.z = -1.18
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.072, 12), rtgBlack)
    cyl.position.set(0, -0.036, 0)
    rtgGroup.add(cyl)
    for (let f = 0; f < 4; f++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.064, 0.0025), darkAlloy)
      fin.position.set(0, -0.036, 0)
      fin.rotation.y = (f / 4) * Math.PI
      rtgGroup.add(fin)
    }
    mesh.add(rtgGroup)
  }

  // Aft Engine Bay Skirt + Twin Flared Main Engine Nozzles
  const engineBase = new THREE.Mesh(new THREE.CylinderGeometry(0.084, 0.064, 0.034, 16), kaptonGold)
  engineBase.position.set(0, -0.172, 0)
  mesh.add(engineBase)
  for (const ez of [-0.024, 0.024]) {
    const nozzle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.011, 0.024, 0.038, 16, 1, true),
      darkAlloy,
    )
    nozzle.position.set(0, -0.204, ez)
    mesh.add(nozzle)
    const inner = new THREE.Mesh(
      new THREE.CylinderGeometry(0.01, 0.022, 0.034, 14, 1, true),
      rtgBlack,
    )
    inner.position.set(0, -0.203, ez)
    mesh.add(inner)
  }

  // 5. Iconic 11-Meter Gold Open-Truss Magnetometer Boom (+X) & 3 Slender RPWS Whip Antennas
  const magLen = 0.44
  const magRootX = 0.088
  const magY = -0.035
  const magTrussRails: readonly [number, number][] = [
    [0.008, 0],
    [-0.006, 0.007],
    [-0.006, -0.007],
  ]
  for (const [my, mz] of magTrussRails) {
    addSpacecraftStrut(
      mesh,
      new THREE.Vector3(magRootX, magY + my, mz),
      new THREE.Vector3(magRootX + magLen, magY + my * 0.65, mz * 0.65),
      0.0018,
      boomGold,
      4,
    )
  }
  for (let b = 0; b <= 10; b++) {
    const bx = magRootX + (b / 10) * magLen
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.0022, 3), boomGold)
    ring.rotation.z = Math.PI / 2
    ring.position.set(bx, magY, 0)
    mesh.add(ring)
  }
  const magSensor = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.016, 0.016), kaptonGold)
  magSensor.position.set(magRootX + magLen + 0.008, magY, 0)
  mesh.add(magSensor)

  // 3 Iconic Long Slender RPWS Radio & Plasma Wave Whip Antennas (120 deg apart!)
  const rpwsDirs = [
    new THREE.Vector3(-0.78, 0.56, 0.28).normalize(),
    new THREE.Vector3(-0.78, -0.58, 0.24).normalize(),
    new THREE.Vector3(-0.35, 0.12, -0.92).normalize(),
  ]
  for (const dir of rpwsDirs) {
    const root = new THREE.Vector3(-0.068, 0.018, 0).addScaledVector(dir, 0.02)
    const tip = root.clone().addScaledVector(dir, 0.36)
    addSpacecraftStrut(mesh, root, tip, 0.0017, whipChrome, 6)
  }

  mesh.scale.set(1.5, 1.5, 1.5)
}
