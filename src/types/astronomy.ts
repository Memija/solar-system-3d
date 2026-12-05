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

export interface MoonData {
  name: string
  radius: number
  displayRadius?: number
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
  description?: string
  imageUrl?: string
  images?: string[]
  links?: LinkData[]
  rings?: RingData[]
  axialTilt?: number
  isDwarfPlanet?: boolean
}

export interface CelestialBodyData {
  name: string
  radius: number
  displayRadius?: number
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
  color: number
  texture?: string
  description: string
  imageUrl: string
  images?: string[]
  links?: LinkData[]
  moons?: MoonData[]
  rings?: RingData[]
  retrograde?: boolean
  ra?: number
  dec?: number
  isDwarfPlanet?: boolean
  axialTilt?: number
}

export interface StarData {
  name: string
  ra: number
  dec: number
  color?: number
  description?: string
  imageUrl?: string
  images?: string[]
  displayRadius?: number
  links?: LinkData[]
}

export interface SpacecraftData {
  name: string
  targetBody?: string
  baseLongitude?: number
  distance: number
  distanceAU?: number
  eccentricity?: number
  period: number
  inclination?: number
  color: number
  description?: string
  imageUrl?: string
  images?: string[]
  displayRadius?: number
  links?: LinkData[]
  escaping?: boolean
  speed?: number
  launchDate?: string
  endDate?: string
}

export interface ConstellationData {
  area?: string | number
  brightestStar?: string
  family?: string
  name: string
  stars: StarData[]
  connections: number[][]
  color: number
  description?: string
  imageUrl?: string
  images?: string[]
  displayRadius?: number
  links?: LinkData[]
}

export interface CometData {
  name: string
  radius: number
  displayRadius?: number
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
  description?: string
  imageUrl?: string
  images?: string[]
  links?: LinkData[]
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
