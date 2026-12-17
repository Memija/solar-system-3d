import * as THREE from 'three'

import {
  addSpacecraftStrut,
  createCrinkledFoilCylinder,
  createSpacecraftMaterial,
  type SpacecraftModelContext,
} from './SpacecraftGeometryHelpers'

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
