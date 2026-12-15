import type { CelestialBodyData } from '../types'
import { DwarfPlanetsData } from './planets/dwarf-planets-data'
import { GasGiantsData } from './planets/gas-giants-data'
import { IceGiantsData } from './planets/ice-giants-data'
import { InnerPlanetsData } from './planets/inner-planets-data'

export const SolarSystemData: CelestialBodyData[] = [
  ...InnerPlanetsData,
  ...GasGiantsData,
  ...IceGiantsData,
  ...DwarfPlanetsData,
]
