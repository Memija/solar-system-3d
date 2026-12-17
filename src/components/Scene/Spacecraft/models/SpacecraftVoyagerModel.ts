import * as THREE from 'three'

import {
  addSpacecraftStrut,
  createSpacecraftMaterial,
  type SpacecraftModelContext,
} from './SpacecraftGeometryHelpers'

export function buildVoyagerModel(
  ctx: SpacecraftModelContext,
  material: THREE.MeshStandardMaterial,
  goldMat: THREE.MeshStandardMaterial,
): void {
  // Authentic Voyager 1 & Voyager 2 Interstellar Probe:
  // True CONCAVE 3.7 m white parabolic HGA dish facing -Z with 3 tripod feed struts & sub-reflector,
  // 10-sided decagonal electronics bus (+Z) with dark thermal louvers & gleaming Golden Record,
  // connected 3-unit finned black MHW-RTG boom, open-truss science scan platform with twin cameras
  // & IRIS spectrometer, 13 m triangular open-truss magnetometer boom, and twin PRA/PWS whip antennas.
  const dishWhite = createSpacecraftMaterial(ctx, 0xc2cad4, 'matte', 0.84, 0.04)
  const dishRearMatte = createSpacecraftMaterial(ctx, 0x3a4350, 'matte', 0.86, 0.05)
  const aftBlanket = createSpacecraftMaterial(ctx, 0x2a313b, 'matte', 0.86, 0.05)
  const dishBack = createSpacecraftMaterial(ctx, 0x262e39, 'dark', 0.58, 0.26)
  const busMetal = createSpacecraftMaterial(ctx, 0x4e5966, 'metal', 0.42, 0.5)
  const trussAlloy = createSpacecraftMaterial(ctx, 0x8e99a6, 'metal', 0.44, 0.5)
  const kaptonGold = createSpacecraftMaterial(ctx, 0xc48f24, 'foil', 0.36, 0.62)
  const recordGold = createSpacecraftMaterial(ctx, 0xdba92e, 'foil', 0.32, 0.64)
  const rtgBlack = createSpacecraftMaterial(ctx, 0x1a1e26, 'dark', 0.58, 0.28)
  const whipGold = createSpacecraftMaterial(ctx, 0xc49532, 'foil', 0.34, 0.62)
  material.userData.pbrBucket = 'metal'
  goldMat.userData.pbrBucket = 'foil'

  const { mesh } = ctx

  // 1. TRUE CONCAVE 3.7 m White Parabolic High-Gain Antenna Dish (facing -Z!)
  //    with dedicated matte dark charcoal rear honeycomb thermal backing & radial stiffening ribs (+Z)
  const dishR = 0.205
  const dishPts: THREE.Vector2[] = []
  const rearDishPts: THREE.Vector2[] = []
  for (let i = 0; i <= 12; i++) {
    const t = i / 12
    const r = t * dishR
    // After rotation.x = -PI/2, Lathe +Y maps to -Z, so +y curves CONCAVE toward -Z!
    const y = 0.056 * t * t
    dishPts.push(new THREE.Vector2(r, y))
    // Offset rear backing shell slightly behind (+Z) inside rim so back of dish is authentic matte dark graphite
    rearDishPts.push(new THREE.Vector2(t * (dishR - 0.002), y - 0.0055))
  }
  const dish = new THREE.Mesh(new THREE.LatheGeometry(dishPts, 36), dishWhite)
  dish.rotation.x = -Math.PI / 2
  dish.position.set(0, 0, -0.025)
  mesh.add(dish)

  const dishRearShell = new THREE.Mesh(new THREE.LatheGeometry(rearDishPts, 36), dishRearMatte)
  dishRearShell.rotation.x = -Math.PI / 2
  dishRearShell.position.set(0, 0, -0.025)
  mesh.add(dishRearShell)

  // 10 two-segment radial structural stiffening ribs hugging the convex rear parabola cleanly
  for (let i = 0; i < 10; i++) {
    const ang = (i / 10) * Math.PI * 2
    const cA = Math.cos(ang)
    const sA = Math.sin(ang)
    const ribR = [0.088, 0.145, 0.198]
    for (let seg = 0; seg < ribR.length - 1; seg++) {
      const r0 = ribR[seg]
      const r1 = ribR[seg + 1]
      const t0 = r0 / dishR
      const t1 = r1 / dishR
      const z0 = -0.025 - (0.056 * t0 * t0 - 0.0095)
      const z1 = -0.025 - (0.056 * t1 * t1 - 0.0095)
      addSpacecraftStrut(
        mesh,
        new THREE.Vector3(cA * r0, sA * r0, z0),
        new THREE.Vector3(cA * r1, sA * r1, z1),
        0.0024,
        dishBack,
        5,
      )
    }
  }

  // Dark outer structural collar rim & rear dish support cone connecting cleanly to the decagonal bus
  const dishRim = new THREE.Mesh(new THREE.TorusGeometry(dishR, 0.0044, 8, 36), dishBack)
  dishRim.position.set(0, 0, -0.079)
  mesh.add(dishRim)
  const dishCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.105, 0.048, 20), dishBack)
  dishCollar.rotation.x = Math.PI / 2
  dishCollar.position.set(0, 0, 0.004)
  mesh.add(dishCollar)

  // Central S/X-band feed horn & 3 crisp tripod struts supporting the sub-reflector at -Z
  const subRefPos = new THREE.Vector3(0, 0, -0.155)
  const feedHorn = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.018, 0.036, 16), busMetal)
  feedHorn.rotation.x = Math.PI / 2
  feedHorn.position.set(0, 0, -0.044)
  mesh.add(feedHorn)
  const subRef = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.032, 16), dishWhite)
  subRef.rotation.x = -Math.PI / 2
  subRef.position.copy(subRefPos)
  mesh.add(subRef)
  const subTip = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.01, 0.022, 12), trussAlloy)
  subTip.rotation.x = Math.PI / 2
  subTip.position.set(0, 0, -0.178)
  mesh.add(subTip)

  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * Math.PI * 2 + Math.PI / 6
    const anchor = new THREE.Vector3(Math.cos(ang) * 0.142, Math.sin(ang) * 0.142, -0.053)
    addSpacecraftStrut(
      mesh,
      anchor,
      new THREE.Vector3(Math.cos(ang) * 0.018, Math.sin(ang) * 0.018, -0.15),
      0.0028,
      trussAlloy,
      6,
    )
  }

  // 2. Ten-Sided Decagonal Bus (+Z), Dark Thermal Louvers & Iconic Golden Record
  const busZ = 0.072
  const bus = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.092, 10), busMetal)
  bus.rotation.x = Math.PI / 2
  bus.position.set(0, 0, busZ)
  mesh.add(bus)

  // 10 distinct bay panels alternating gold thermal blankets & dark louver slats
  for (let i = 0; i < 10; i++) {
    const ang = (i / 10) * Math.PI * 2
    const bay = new THREE.Mesh(
      new THREE.BoxGeometry(0.046, 0.01, 0.078),
      i % 3 === 0 ? kaptonGold : rtgBlack,
    )
    bay.position.set(Math.cos(ang) * 0.093, Math.sin(ang) * 0.093, busZ)
    bay.rotation.z = ang + Math.PI / 2
    mesh.add(bay)
  }
  // Aft propulsion propellant sphere housing behind bus (+Z) wrapped in matte charcoal thermal blanket
  const aftTank = new THREE.Mesh(new THREE.SphereGeometry(0.056, 16, 12), aftBlanket)
  aftTank.position.set(0, 0, busZ + 0.046)
  mesh.add(aftTank)
  const aftFlange = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.0045, 8, 20), kaptonGold)
  aftFlange.position.set(0, 0, busZ + 0.048)
  mesh.add(aftFlange)
  const aftNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.022, 0.026, 14), dishBack)
  aftNozzle.rotation.x = Math.PI / 2
  aftNozzle.position.set(0, 0, busZ + 0.102)
  mesh.add(aftNozzle)

  // Iconic Voyager Golden Record mounted prominently on the +X face of the decagonal bus
  const recordCover = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.028, 0.006, 24),
    recordGold,
  )
  recordCover.rotation.z = Math.PI / 2
  recordCover.position.set(0.1, 0, busZ)
  mesh.add(recordCover)
  const recordRing = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.0014, 6, 20), dishBack)
  recordRing.rotation.y = Math.PI / 2
  recordRing.position.set(0.1035, 0, busZ)
  mesh.add(recordRing)

  // 3. Connected 3-Unit Finned Black MHW-RTG Power Boom (-X, -Y, +Z)
  const rtgRoot = new THREE.Vector3(-0.068, -0.062, busZ + 0.01)
  const rtgDir = new THREE.Vector3(-0.56, -0.78, 0.28).normalize()
  const rtgEnd = rtgRoot.clone().addScaledVector(rtgDir, 0.255)
  addSpacecraftStrut(mesh, rtgRoot, rtgEnd, 0.006, trussAlloy, 8)
  // Diagonal brace anchoring RTG boom back to the bus
  addSpacecraftStrut(
    mesh,
    new THREE.Vector3(-0.088, 0.01, busZ),
    rtgRoot.clone().addScaledVector(rtgDir, 0.11),
    0.0032,
    trussAlloy,
    6,
  )

  const rtgQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), rtgDir)
  for (let i = 0; i < 3; i++) {
    const center = rtgRoot.clone().addScaledVector(rtgDir, 0.072 + i * 0.068)
    const rtgUnit = new THREE.Group()
    rtgUnit.position.copy(center)
    rtgUnit.quaternion.copy(rtgQuat)
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.058, 14), rtgBlack)
    rtgUnit.add(cyl)
    for (let f = 0; f < 4; f++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.052, 0.0028), dishBack)
      fin.rotation.y = (f / 4) * Math.PI
      rtgUnit.add(fin)
    }
    mesh.add(rtgUnit)
  }

  // 4. Connected Open-Truss Science Scan Platform Boom (+X, +Y, +Z)
  const sciRoot = new THREE.Vector3(0.055, 0.075, busZ)
  const sciDir = new THREE.Vector3(0.42, 0.88, 0.22).normalize()
  const sciTip = sciRoot.clone().addScaledVector(sciDir, 0.265)
  const sciSide = new THREE.Vector3().crossVectors(sciDir, new THREE.Vector3(0, 0, 1)).normalize()
  const sciUp = new THREE.Vector3().crossVectors(sciSide, sciDir).normalize()

  // Triangular open-truss science boom
  const sciRails: readonly [number, number][] = [
    [0.01, 0],
    [-0.008, 0.009],
    [-0.008, -0.009],
  ]
  for (const [a, b] of sciRails) {
    const off = sciSide.clone().multiplyScalar(a).addScaledVector(sciUp, b)
    addSpacecraftStrut(
      mesh,
      sciRoot.clone().add(off),
      sciTip.clone().add(off),
      0.0022,
      trussAlloy,
      5,
    )
  }
  // Mid-boom Cosmic Ray / LECP / Plasma instrument pods
  for (const frac of [0.38, 0.66]) {
    const podPos = sciRoot.clone().addScaledVector(sciDir, 0.265 * frac)
    const pod = new THREE.Mesh(
      new THREE.BoxGeometry(0.026, 0.024, 0.024),
      frac < 0.5 ? kaptonGold : busMetal,
    )
    pod.position.copy(podPos).addScaledVector(sciSide, 0.016)
    mesh.add(pod)
  }
  // Detailed Voyager Scan Platform (ISS narrow/wide cameras, IRIS infrared drum, UVS)
  const scanBox = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.044, 0.046), kaptonGold)
  scanBox.position.copy(sciTip)
  mesh.add(scanBox)
  const issTele = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.054, 14), dishBack)
  issTele.rotation.z = Math.PI / 2
  issTele.position.copy(sciTip).add(new THREE.Vector3(-0.036, 0.01, -0.012))
  mesh.add(issTele)
  const irisDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.032, 14), busMetal)
  irisDrum.rotation.x = Math.PI / 2
  irisDrum.position.copy(sciTip).add(new THREE.Vector3(0.014, -0.012, -0.028))
  mesh.add(irisDrum)

  // 5. Iconic 13-Meter Open-Truss Magnetometer Boom (-X, +Y) & Twin PRA/PWS Whip Antennas
  const magRoot = new THREE.Vector3(-0.072, 0.058, busZ + 0.01)
  const magDir = new THREE.Vector3(-0.82, 0.55, 0.16).normalize()
  const magLen = 0.68
  const magSide = new THREE.Vector3().crossVectors(magDir, new THREE.Vector3(0, 0, 1)).normalize()
  const magUp = new THREE.Vector3().crossVectors(magSide, magDir).normalize()
  const magRails: readonly [number, number][] = [
    [0.007, 0],
    [-0.005, 0.006],
    [-0.005, -0.006],
  ]
  for (const [a, b] of magRails) {
    const off = magSide.clone().multiplyScalar(a).addScaledVector(magUp, b)
    addSpacecraftStrut(
      mesh,
      magRoot.clone().add(off),
      magRoot.clone().addScaledVector(magDir, magLen).add(off.clone().multiplyScalar(0.65)),
      0.0014,
      trussAlloy,
      4,
    )
  }
  // Cross-batten rings & dual fluxgate magnetometer cubes along the boom
  for (let b = 1; b <= 12; b++) {
    const p = magRoot.clone().addScaledVector(magDir, (b / 12) * magLen)
    const batten = new THREE.Mesh(new THREE.CylinderGeometry(0.0075, 0.0075, 0.0018, 3), trussAlloy)
    batten.position.copy(p)
    batten.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), magDir)
    mesh.add(batten)
  }
  for (const frac of [0.58, 1.0]) {
    const mCube = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.012, 0.012), kaptonGold)
    mCube.position.copy(magRoot).addScaledVector(magDir, magLen * frac)
    mesh.add(mCube)
  }

  // Two Iconic Long Slender 10 m PRA / PWS Whip Antennas extending in a clean V opposite the scan boom
  const whip1Dir = new THREE.Vector3(0.45, -0.82, 0.36).normalize()
  const whip2Dir = new THREE.Vector3(-0.18, -0.84, 0.51).normalize()
  const whipRoot = new THREE.Vector3(0.018, -0.072, busZ + 0.025)
  addSpacecraftStrut(
    mesh,
    whipRoot,
    whipRoot.clone().addScaledVector(whip1Dir, 0.44),
    0.0016,
    whipGold,
    6,
  )
  addSpacecraftStrut(
    mesh,
    whipRoot,
    whipRoot.clone().addScaledVector(whip2Dir, 0.44),
    0.0016,
    whipGold,
    6,
  )

  mesh.scale.set(2, 2, 2)
}
