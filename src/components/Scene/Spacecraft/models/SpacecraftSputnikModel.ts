import * as THREE from 'three'

import { createSpacecraftMaterial, type SpacecraftModelContext } from './SpacecraftGeometryHelpers'

export function buildSputnikModel(
  ctx: SpacecraftModelContext,
  silverFoil: THREE.MeshStandardMaterial,
): void {
  // Authentic Sputnik 1 (PS-1, 1957):
  // Mirror-polished 58 cm AMG6T aluminum-magnesium-titanium pressurized sphere oriented nose-forward (+X),
  // with bolted equatorial hemisphere seam, sensor/charging ports, aft separation flange, and four
  // symmetrically swept-back (35 deg) whip antennas (two 2.9 m & two 2.4 m) mounted on streamlined
  // fairing saddles, dark Bakelite dielectric insulator cones, and machined spring-hinge collars.
  const polishedShell = createSpacecraftMaterial(ctx, 0xe6ecf2, 'chrome', 0.14, 0.69)
  const satinAlloy = createSpacecraftMaterial(ctx, 0xbcc6d1, 'metal', 0.3, 0.6)
  const machinedSteel = createSpacecraftMaterial(ctx, 0x94a0ad, 'metal', 0.34, 0.58)
  const antennaWhipMat = createSpacecraftMaterial(ctx, 0xd5dde6, 'chrome', 0.18, 0.68)
  const bakeliteInsulator = createSpacecraftMaterial(ctx, 0x3a2b24, 'dark', 0.42, 0.22)
  const darkRecess = createSpacecraftMaterial(ctx, 0x181c22, 'dark', 0.5, 0.3)
  silverFoil.userData.pbrBucket = 'metal'

  const { mesh } = ctx
  const R = 0.115 // Sphere radius (~29 cm scaled cleanly)
  const sphereCenterX = 0.085 // Shift sphere slightly forward (+X) so center of mass sits nicely with swept antennas

  // 1. High-resolution mirror-polished pressurized aluminum sphere (forward & aft hemispheres)
  const sphereGeo = new THREE.SphereGeometry(R, 44, 32)
  const sphere = new THREE.Mesh(sphereGeo, polishedShell)
  sphere.position.set(sphereCenterX, 0, 0)
  mesh.add(sphere)

  // 2. Equatorial hemisphere-joining seam groove, stepped flange band & 36 circumferential rivet bolts
  const seamPlaneX = sphereCenterX - 0.012
  const seamR = Math.sqrt(Math.max(0.001, R * R - 0.012 * 0.012))

  // Subtle dark recessed join line between the two hemispheres
  const seamGroove = new THREE.Mesh(
    new THREE.TorusGeometry(seamR + 0.0004, 0.0014, 8, 48),
    darkRecess,
  )
  seamGroove.rotation.y = Math.PI / 2
  seamGroove.position.set(seamPlaneX, 0, 0)
  mesh.add(seamGroove)

  // Stepped brushed-aluminum sealing lip flanking the seam
  const seamCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(seamR + 0.0012, seamR + 0.0012, 0.007, 44, 1, true),
    satinAlloy,
  )
  seamCollar.rotation.z = -Math.PI / 2
  seamCollar.position.set(seamPlaneX, 0, 0)
  mesh.add(seamCollar)

  // 36 tiny bolted fasteners circling the equatorial seam flange (as seen on Sputnik 1 museum replica)
  const boltGeo = new THREE.CylinderGeometry(0.0016, 0.0016, 0.0024, 6)
  for (let b = 0; b < 36; b++) {
    const ang = (b / 36) * Math.PI * 2
    const bolt = new THREE.Mesh(boltGeo, machinedSteel)
    const cy = Math.cos(ang)
    const cz = Math.sin(ang)
    bolt.position.set(seamPlaneX + 0.0042, cy * (seamR - 0.0005), cz * (seamR - 0.0005))
    bolt.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, cy, cz))
    mesh.add(bolt)
  }

  // Small nitrogen-pressurization & thermal-sensor ports just ahead of the equatorial seam
  const sensorPorts: readonly [number, number][] = [
    [0.18, 0.0028],
    [0.27, 0.0018],
    [0.09, 0.0018],
    [-0.42, 0.0034],
  ]
  for (const [pAng, pRad] of sensorPorts) {
    const cy = Math.cos(pAng)
    const cz = Math.sin(pAng)
    const port = new THREE.Mesh(new THREE.CylinderGeometry(pRad, pRad, 0.0025, 10), darkRecess)
    port.position.set(seamPlaneX + 0.011, cy * (seamR - 0.0008), cz * (seamR - 0.0008))
    port.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(0.08, cy, cz).normalize(),
    )
    mesh.add(port)
  }

  // Aft R-7 Block-A launch separation adapter ring on the rear (-X) pole (forward dome stays mirror-smooth)
  const aftAdapter = new THREE.Mesh(new THREE.TorusGeometry(R * 0.36, 0.0028, 8, 32), machinedSteel)
  aftAdapter.rotation.y = Math.PI / 2
  aftAdapter.position.set(sphereCenterX - R * 0.93, 0, 0)
  mesh.add(aftAdapter)

  // 3. Four Symmetrically Swept-Back Whip Antennas (35 deg half-angle from aft -X axis)
  // Real PS-1 featured alternating dipole pairs: two 2.9 m (20 MHz) & two 2.4 m (40 MHz) tapered whips
  const sweepAngle = THREE.MathUtils.degToRad(35)
  const mountPolarAngle = THREE.MathUtils.degToRad(58) // Mounted ~32 deg ahead of equator on upper hemisphere
  const upY = new THREE.Vector3(0, 1, 0)

  const addOrientedPart = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    offsetAlongDir: number,
  ): THREE.Mesh => {
    const m = new THREE.Mesh(geo, mat)
    m.position.copy(origin).addScaledVector(dir, offsetAlongDir)
    m.quaternion.setFromUnitVectors(upY, dir)
    mesh.add(m)
    return m
  }

  for (let i = 0; i < 4; i++) {
    const azimuth = (i / 4) * Math.PI * 2 + Math.PI / 4 // 45, 135, 225, 315 deg -> clean X-silhouette
    const cosAz = Math.cos(azimuth)
    const sinAz = Math.sin(azimuth)

    // Surface normal at the antenna mounting bracket on the sphere
    const radialDir = new THREE.Vector3(
      Math.cos(mountPolarAngle),
      Math.sin(mountPolarAngle) * cosAz,
      Math.sin(mountPolarAngle) * sinAz,
    ).normalize()

    // Exact symmetric swept-back whip direction (35 deg outward from -X axis)
    const sweepDir = new THREE.Vector3(
      -Math.cos(sweepAngle),
      Math.sin(sweepAngle) * cosAz,
      Math.sin(sweepAngle) * sinAz,
    ).normalize()

    // Seat mounting bracket directly onto the sphere surface using exact sphere meridian tangent
    const saddlePos = new THREE.Vector3(sphereCenterX, 0, 0).addScaledVector(radialDir, R)
    const tangentAft = new THREE.Vector3(
      -Math.sin(mountPolarAngle),
      Math.cos(mountPolarAngle) * cosAz,
      Math.cos(mountPolarAngle) * sinAz,
    ).normalize()
    const tangentSide = new THREE.Vector3().crossVectors(radialDir, tangentAft).normalize()
    const saddleBasis = new THREE.Matrix4().makeBasis(tangentSide, tangentAft, radialDir)

    // (a) Sculpted streamlined aluminum fairing saddle pitched flush into the forward dome
    // so its leading nose melts cleanly into the sphere while its rear houses the Bakelite cone
    const saddleGeo = new THREE.CylinderGeometry(0.0104, 0.0046, 0.036, 6)
    saddleGeo.scale(1.18, 1.0, 0.9)
    const saddle = new THREE.Mesh(saddleGeo, machinedSteel)
    const pitchDown = new THREE.Matrix4().makeRotationX(0.22) // pitches -tangentAft tip cleanly into the sphere
    saddle.quaternion.setFromRotationMatrix(saddleBasis.clone().multiply(pitchDown))
    saddle.position
      .copy(saddlePos)
      .addScaledVector(radialDir, 0.0018)
      .addScaledVector(tangentAft, -0.008)
    mesh.add(saddle)

    // Raised machined collar flange where the Bakelite cone exits the aluminum saddle
    const mountRoot = saddlePos
      .clone()
      .addScaledVector(radialDir, 0.0055)
      .addScaledVector(tangentAft, 0.006)
    addOrientedPart(
      new THREE.CylinderGeometry(0.0094, 0.01, 0.006, 12),
      satinAlloy,
      mountRoot,
      sweepDir,
      0.001,
    )

    // (b) Tapered dark brown Bakelite dielectric insulator cone emerging cleanly out of the saddle
    addOrientedPart(
      new THREE.CylinderGeometry(0.0056, 0.0088, 0.028, 12),
      bakeliteInsulator,
      mountRoot,
      sweepDir,
      0.016,
    )

    // (c) Machined stainless-steel spring-hinge collar & ribbed clevis deployment joint
    addOrientedPart(
      new THREE.CylinderGeometry(0.0066, 0.0066, 0.007, 12),
      machinedSteel,
      mountRoot,
      sweepDir,
      0.033,
    )
    addOrientedPart(
      new THREE.CylinderGeometry(0.0052, 0.006, 0.014, 12),
      satinAlloy,
      mountRoot,
      sweepDir,
      0.043,
    )
    addOrientedPart(
      new THREE.CylinderGeometry(0.0064, 0.0064, 0.005, 12),
      machinedSteel,
      mountRoot,
      sweepDir,
      0.052,
    )

    // (d) Spring-loaded folding knuckle shroud transitioning cleanly into the whip rod
    addOrientedPart(
      new THREE.CylinderGeometry(0.0042, 0.0058, 0.022, 10),
      satinAlloy,
      mountRoot,
      sweepDir,
      0.065,
    )

    // (e) Slender tapered polished aluminum whip rod (alternating 2.9 m and 2.4 m lengths!)
    const whipLen = i % 2 === 0 ? 0.48 : 0.4
    addOrientedPart(
      new THREE.CylinderGeometry(0.0017, 0.0038, whipLen, 10),
      antennaWhipMat,
      mountRoot,
      sweepDir,
      0.076 + whipLen * 0.5,
    )

    // Tiny rounded metallic tip cap
    const tipPos = mountRoot.clone().addScaledVector(sweepDir, 0.076 + whipLen)
    const tipCap = new THREE.Mesh(new THREE.SphereGeometry(0.0022, 8, 6), machinedSteel)
    tipCap.position.copy(tipPos)
    mesh.add(tipCap)
  }

  mesh.scale.set(1.5, 1.5, 1.5)
}
