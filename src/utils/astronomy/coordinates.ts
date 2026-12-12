/**
 * J2000 astronomical epoch constants, sidereal time, and spherical coordinate conversions.
 */

export interface Point3D {
  x: number
  y: number
  z: number
}

export const J2000_OBLIQUITY_DEG = 23.43928
export const J2000_OBLIQUITY_RAD = (J2000_OBLIQUITY_DEG * Math.PI) / 180
export const J2000_JD = 2451545.0
export const JULIAN_CENTURY_DAYS = 36525
export const DEG_TO_RAD = Math.PI / 180
export const TWO_PI = Math.PI * 2

const COS_OBLIQUITY = Math.cos(J2000_OBLIQUITY_RAD)
const SIN_OBLIQUITY = Math.sin(J2000_OBLIQUITY_RAD)

/**
 * Wraps an angle in radians into the signed interval [-PI, PI].
 */
export function wrapSignedAngle(rad: number): number {
  let wrapped = rad % TWO_PI
  if (wrapped > Math.PI) {
    wrapped -= TWO_PI
  }
  if (wrapped < -Math.PI) {
    wrapped += TWO_PI
  }
  return wrapped
}

/**
 * Computes IAU 1982 Greenwich Mean Sidereal Time (GMST) in [0, 2*PI) radians
 * from fractional days elapsed since J2000.0 (2000-01-01T12:00:00Z, JD 2451545.0).
 */
export function computeGMSTRadians(daysSinceJ2000: number): number {
  if (!Number.isFinite(daysSinceJ2000)) {
    return 0
  }
  const T = daysSinceJ2000 / JULIAN_CENTURY_DAYS
  const wholeDays = Math.trunc(daysSinceJ2000)
  const fracDays = daysSinceJ2000 - wholeDays
  const linearDeg = (0.98564736629 * wholeDays + 360.98564736629 * fracDays) % 360
  const gmstDeg = 280.46061837 + linearDeg + 0.000387933 * T * T - (T * T * T) / 38710000
  const wrappedDeg = ((gmstDeg % 360) + 360) % 360
  return wrappedDeg * DEG_TO_RAD
}

/**
 * Converts J2000 Equatorial coordinates (Right Ascension in hours, Declination in degrees)
 * into Three.js J2000 Ecliptic scene coordinates.
 */
export function equatorialToEcliptic3D(
  raHours: number,
  decDeg: number,
  radius: number,
  out: Point3D = { x: 0, y: 0, z: 0 },
): Point3D {
  const raRad = (raHours / 24) * TWO_PI
  const decRad = decDeg * DEG_TO_RAD
  const cosDec = Math.cos(decRad)

  const xEq = radius * cosDec * Math.cos(raRad)
  const yEq = radius * Math.sin(decRad)
  const zEq = -radius * cosDec * Math.sin(raRad)

  out.x = xEq
  out.y = yEq * COS_OBLIQUITY + zEq * SIN_OBLIQUITY
  out.z = -yEq * SIN_OBLIQUITY + zEq * COS_OBLIQUITY
  return out
}
