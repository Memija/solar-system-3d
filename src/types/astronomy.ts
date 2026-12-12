export interface LinkData {
  title: string
  url: string
}

export interface RingData {
  innerRadius: number
  outerRadius: number
  color: number
  opacity?: number
}

/** Shared display metadata supported by all catalog entries opened in the dossier modal. */
export interface CelestialDisplayMeta {
  name: string
  displayRadius?: number
  description?: string
  imageUrl?: string
  images?: string[]
  links?: LinkData[]
}

/** Shared orbital and physical fields for major bodies, dwarf planets, and moons. */
export interface OrbitalBodyData extends CelestialDisplayMeta {
  radius: number
  baseLongitude?: number
  distance: number
  distanceAU?: number
  eccentricity?: number
  period: number
  inclination?: number
  longitudeOfPerihelion?: number
  longitudeOfAscendingNode?: number
  rotationPeriodDays?: number
  baseRotation?: number
  tidallyLocked?: boolean
  retrograde?: boolean
  color: number
  texture?: string
  rings?: RingData[]
  axialTilt?: number
  isDwarfPlanet?: boolean
}

export type MoonData = OrbitalBodyData

export interface CelestialBodyData extends OrbitalBodyData {
  description: string
  imageUrl: string
  moons?: MoonData[]
  ra?: number
  dec?: number
}

export interface StarData extends CelestialDisplayMeta {
  ra: number
  dec: number
  color?: number
}

export interface SpacecraftData extends CelestialDisplayMeta {
  targetBody?: string
  baseLongitude?: number
  distance: number
  distanceAU?: number
  eccentricity?: number
  period: number
  inclination?: number
  color: number
  escaping?: boolean
  speed?: number
  launchDate?: string
  endDate?: string
}

export interface ConstellationData extends CelestialDisplayMeta {
  area?: string | number
  brightestStar?: string
  family?: string
  stars: StarData[]
  connections: number[][]
  color: number
}

export interface CometData extends CelestialDisplayMeta {
  radius: number
  baseLongitude?: number
  distanceAU?: number
  semiMajorAxis: number
  eccentricity: number
  period: number
  inclination: number
  argumentOfPeriapsis: number
  longitudeOfAscendingNode?: number
  color: number
  texture?: string
}

export interface OrbitalBasis {
  px: number
  py: number
  pz: number
  qx: number
  qy: number
  qz: number
}

export interface KeplerianState {
  x: number
  y: number
  z: number
  tx: number
  ty: number
  tz: number
}

export type CelestialModalData =
  CelestialBodyData | MoonData | StarData | ConstellationData | CometData | SpacecraftData
